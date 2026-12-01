import { asc, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { bankMovements, categories, payments, products, reservations, settings, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { cancelReservation, createReservation, getReservation, pickUpReservation } from "@/reservations/service";
import { type BankFeed, type BankMovement, importMovements, simulateIncomingPayment } from "./bank-feed";
import { confirmCardPayment, recordPayment, refundReservation, startCardPayment } from "./service";
import { type FakeCard, createFakeCard } from "./stripe-fake";

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00"; // Tuesday
const PICKUP = { date: "2026-12-02", time: "15:00" };

/** 100 Kč, only the 06:00 run, Cutoff 12 hours before: 2026-12-01 18:00 for a bake on 2026-12-02. */
let early: number;
/** 250 Kč: ten of them are 2,500 Kč, which a Guest's Reservation waits for Staff to confirm. */
let dort: number;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const add = async (slug: string, priceMinor: number, runs: { ovenTime: string; cutoffHours: number }[]) => {
    const [row] = await db
      .insert(products)
      .values({ slug, categoryId: category.id, name: { cs: slug }, description: { cs: "" }, priceMinor })
      .returning({ id: products.id });
    await db
      .insert(standardSchedule)
      .values(runs.map((run) => ({ productId: row.id, weekdays: [1, 2, 3, 4, 5, 6, 7], counterStock: 1000, ...run })));
    return row.id;
  };
  early = await add("early", 10_000, [{ ovenTime: "06:00", cutoffHours: 12 }]);
  dort = await add("dort", 25_000, [
    { ovenTime: "06:00", cutoffHours: 12 },
    { ovenTime: "14:30", cutoffHours: 2 },
  ]);
});

let card: FakeCard;

beforeEach(async () => {
  setNow(NOW);
  card = createFakeCard();
  await db.delete(reservations);
  await db.delete(bankMovements);
  await db.delete(settings);
});

afterEach(() => {
  resetClock();
  vi.restoreAllMocks();
});

async function book(productId: number, quantity: number) {
  const result = await createReservation(db, {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId, quantity }],
    pickup: PICKUP,
  });
  if (result.kind !== "created") throw new Error(`Expected created, got ${JSON.stringify(result)}`);
  const [row] = await db.select({ id: reservations.id }).from(reservations).where(eq(reservations.accessToken, result.accessToken));
  return { accessToken: result.accessToken, id: row.id, status: result.status };
}

/** A confirmed Reservation of 100 Kč. */
const small = () => book(early, 1);
/** A pending Reservation of 2,500 Kč. */
const big = () => book(dort, 10);

let counter = 0;
/** A movement that a bank would give for the Reservation: its total, in CZK, with its id as the variable symbol. */
function movement(reservationId: number, overrides: Partial<BankMovement> = {}): BankMovement {
  counter += 1;
  return {
    id: `BANK-${counter}`,
    amountMinor: 10_000,
    currency: "CZK",
    variableSymbol: String(reservationId),
    receivedAt: new Date(NOW),
    ...overrides,
  };
}

const feedOf = (...movements: BankMovement[]): BankFeed => ({ incoming: async () => movements });
const importOf = (...movements: BankMovement[]) => importMovements(db, feedOf(...movements));
const storedPayments = () => db.select().from(payments).orderBy(asc(payments.id));

describe("matching a payment", () => {
  it("marks a confirmed Reservation paid by transfer", async () => {
    const booking = await small();

    expect(await importOf(movement(booking.id))).toEqual(["matched"]);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({
      status: "confirmed",
      paymentState: "paid",
      paidBy: "bank_transfer",
      refundDue: false,
    });
    expect(await storedPayments()).toMatchObject([
      { method: "bank_transfer", amountMinor: 10_000, paymentIntentId: null, refundDue: false, reservationId: booking.id },
    ]);
  });

  it("confirms a pending Reservation when it is paid", async () => {
    const booking = await big();
    expect(booking.status).toBe("pending");

    expect(await importOf(movement(booking.id, { amountMinor: 250_000 }))).toEqual(["matched"]);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });

  it("takes a variable symbol with leading zeros", async () => {
    const booking = await small();
    const symbol = String(booking.id).padStart(10, "0");

    expect(await importOf(movement(booking.id, { variableSymbol: symbol }))).toEqual(["matched"]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid" });
  });

  it("says what happened to each movement of the feed, in its own transaction", async () => {
    const one = await small();
    const two = await small();
    const results = await importOf(movement(one.id), movement(999_999), movement(two.id));

    expect(results).toEqual(["matched", "unmatched", "matched"]);
  });

  it("stores the movements it could not match, with no Reservation", async () => {
    await small();
    await importOf(movement(999_999, { id: "BANK-X" }));

    expect(await db.select().from(bankMovements)).toMatchObject([{ movementId: "BANK-X", reservationId: null, variableSymbol: "999999" }]);
    expect(await storedPayments()).toEqual([]);
  });
});

describe("the same payment twice", () => {
  it("is paid once when it comes twice in one import", async () => {
    const booking = await small();
    const same = movement(booking.id);

    expect(await importOf(same, same)).toEqual(["matched", "duplicate"]);

    expect(await storedPayments()).toHaveLength(1);
    expect(await db.select().from(bankMovements)).toHaveLength(1);
  });

  it("is paid once when the feed gives it again in a later import", async () => {
    const booking = await small();
    const same = movement(booking.id);

    expect(await importOf(same)).toEqual(["matched"]);
    expect(await importOf(same)).toEqual(["duplicate"]);

    expect(await storedPayments()).toHaveLength(1);
  });

  it("is paid once when two imports run at the same moment", async () => {
    const booking = await small();
    const same = movement(booking.id);

    const results = (await Promise.all([importOf(same), importOf(same)])).flat();

    expect(results.sort()).toEqual(["duplicate", "matched"]);
    expect(await storedPayments()).toHaveLength(1);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid" });
  });

  it("is a duplicate also when its first time was unmatched, and changes nothing", async () => {
    const booking = await small();
    const wrong = movement(booking.id, { amountMinor: 9_999 });
    expect(await importOf(wrong)).toEqual(["unmatched"]);

    // The bank gives the same id again, now with the right amount: the first answer stands.
    expect(await importOf({ ...wrong, amountMinor: 10_000 })).toEqual(["duplicate"]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "unpaid" });
  });

  it("records one payment when an unknown Reservation's movement comes at the same moment twice", async () => {
    const same = movement(999_999);
    const results = (await Promise.all([importOf(same), importOf(same)])).flat();
    expect(results.sort()).toEqual(["duplicate", "unmatched"]);
    expect(await db.select().from(bankMovements)).toHaveLength(1);
  });
});

describe("what stays unmatched", () => {
  it.each([
    ["one haléř less", 9_999],
    ["one haléř more", 10_001],
  ])("a payment of %s than the total", async (_name, amountMinor) => {
    const booking = await small();

    expect(await importOf(movement(booking.id, { amountMinor }))).toEqual(["unmatched"]);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "unpaid", paidBy: null });
    expect(await storedPayments()).toEqual([]);
    expect(card.calls).toEqual([]);
  });

  it.each([
    ["an unknown variable symbol", "999999"],
    ["no variable symbol", null],
    ["a variable symbol with letters", "12ab"],
    ["a variable symbol with a sign", "-1"],
    ["a variable symbol with a decimal point", "1.5"],
    ["a variable symbol with spaces", " 1 "],
    ["an empty variable symbol", ""],
    ["a variable symbol above the largest id", "2147483648"],
    ["a variable symbol of 30 digits", "9".repeat(30)],
  ])("%s", async (_name, variableSymbol) => {
    const booking = await small();

    expect(await importOf(movement(booking.id, { variableSymbol }))).toEqual(["unmatched"]);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "unpaid" });
  });

  it("a payment in another currency", async () => {
    const booking = await small();
    expect(await importOf(movement(booking.id, { currency: "EUR" }))).toEqual(["unmatched"]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "unpaid" });
  });

  it("a payment for a cancelled Reservation", async () => {
    const booking = await small();
    await cancelReservation(db, card, booking.accessToken);

    expect(await importOf(movement(booking.id))).toEqual(["unmatched"]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "cancelled", paymentState: "unpaid" });
  });

  it("a payment for a Reservation that was picked up", async () => {
    const booking = await small();
    await pickUpReservation(db, booking.id);

    expect(await importOf(movement(booking.id))).toEqual(["unmatched"]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "picked_up", paymentState: "unpaid" });
  });

  it("a payment for a No-show", async () => {
    const booking = await small();
    setNow("2026-12-03T10:00:00+01:00");

    expect(await importOf(movement(booking.id))).toEqual(["unmatched"]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "no_show", paymentState: "unpaid" });
  });

  it("a payment for a Reservation that is paid by card already", async () => {
    const booking = await small();
    await startCardPayment(db, card, booking.accessToken, "cs");
    card.pay(card.sessions[0].id);
    await confirmCardPayment(db, card, booking.accessToken, card.sessions[0].id);

    expect(await importOf(movement(booking.id))).toEqual(["unmatched"]);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid", paidBy: "card" });
    expect(await storedPayments()).toMatchObject([{ method: "card" }]);
  });

  it("a second, different payment for a Reservation that is paid by transfer", async () => {
    const booking = await small();

    expect(await importOf(movement(booking.id), movement(booking.id))).toEqual(["matched", "unmatched"]);

    expect(await storedPayments()).toHaveLength(1);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid", paidBy: "bank_transfer" });
  });
});

describe("a card payment after a transfer", () => {
  it("is refunded like any second payment, and the transfer stays the payment", async () => {
    const booking = await small();
    await importOf(movement(booking.id));
    const created = await card.createCheckout({
      reservationId: booking.id,
      pickupCode: "R-0000",
      amountMinor: 10_000,
      locale: "cs",
      successUrl: "https://x/ok",
      cancelUrl: "https://x/no",
      expiresAt: new Date(NOW),
    });
    const session = card.pay(created.id);

    await recordPayment(db, card, {
      method: "card",
      externalId: session.id,
      reservationId: booking.id,
      amountMinor: 10_000,
      paymentIntentId: session.paymentIntentId,
    });

    expect(card.refunds).toHaveLength(1);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid", paidBy: "bank_transfer" });
    expect(await storedPayments()).toMatchObject([
      { method: "bank_transfer", refundedAt: null },
      { method: "card", refundDue: true, refundedAt: expect.any(Date) },
    ]);
  });
});

describe("simulating the incoming payment", () => {
  it("pays the Reservation through the matcher and answers that it changed", async () => {
    const booking = await small();

    expect(await simulateIncomingPayment(db, booking.id)).toEqual({ kind: "changed", pickupDate: "2026-12-02" });

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid", paidBy: "bank_transfer" });
    expect(await db.select().from(bankMovements)).toMatchObject([
      { movementId: `DEMO-${booking.id}`, amountMinor: 10_000, currency: "CZK", variableSymbol: String(booking.id), reservationId: booking.id },
    ]);
  });

  it("is the same payment on a double click", async () => {
    const booking = await small();

    const results = await Promise.all([simulateIncomingPayment(db, booking.id), simulateIncomingPayment(db, booking.id)]);
    expect(results.map((result) => result.kind).sort()).toEqual(["changed", "unchanged"]);
    expect(await simulateIncomingPayment(db, booking.id)).toEqual({ kind: "unchanged", pickupDate: "2026-12-02" });

    expect(await storedPayments()).toHaveLength(1);
  });

  it("changes nothing for a Reservation that cannot take the payment, and says not_found for an unknown one", async () => {
    const cancelled = await small();
    await cancelReservation(db, card, cancelled.accessToken);

    expect(await simulateIncomingPayment(db, cancelled.id)).toEqual({ kind: "unchanged", pickupDate: "2026-12-02" });
    expect(await simulateIncomingPayment(db, 999_999)).toEqual({ kind: "not_found" });
    expect(await storedPayments()).toEqual([]);
  });

  it("confirms a pending Reservation", async () => {
    const booking = await big();
    expect(await simulateIncomingPayment(db, booking.id)).toMatchObject({ kind: "changed" });
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });
});

describe("giving a transfer back", () => {
  it("is by hand: cancelling before the Cutoff marks it due and sends nothing to Stripe", async () => {
    const booking = await small();
    await importOf(movement(booking.id));

    expect(await cancelReservation(db, card, booking.accessToken)).toBe(true);

    expect(card.calls).toEqual([]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({
      status: "cancelled",
      paymentState: "paid",
      paidBy: "bank_transfer",
      refundDue: true,
    });
  });

  it("is done by Staff once, whenever the Reservation is not open, and calls nothing", async () => {
    const booking = await small();
    await importOf(movement(booking.id));
    await cancelReservation(db, card, booking.accessToken);

    expect(await refundReservation(db, card, booking.id)).toEqual({ kind: "changed", pickupDate: "2026-12-02" });
    expect(await refundReservation(db, card, booking.id)).toEqual({ kind: "unchanged", pickupDate: "2026-12-02" });

    expect(card.calls).toEqual([]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "refunded", paidBy: null, refundDue: false });
    expect(await storedPayments()).toMatchObject([{ method: "bank_transfer", refundId: null, refundedAt: expect.any(Date) }]);
  });

  it("stays paid, without a due refund, when it is cancelled after the Cutoff", async () => {
    const booking = await small();
    await importOf(movement(booking.id));
    setNow("2026-12-01T19:00:00+01:00");
    await cancelReservation(db, card, booking.accessToken);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid", paidBy: "bank_transfer", refundDue: false });
    expect(await refundReservation(db, card, booking.id)).toMatchObject({ kind: "changed" });
  });

  it("is not done while the Reservation is open", async () => {
    const booking = await small();
    await importOf(movement(booking.id));

    expect(await refundReservation(db, card, booking.id)).toMatchObject({ kind: "unchanged" });
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "paid" });
  });

  it("shows no payment method and no due refund for an unpaid Reservation", async () => {
    const booking = await small();
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paidBy: null, refundDue: false });
  });
});
