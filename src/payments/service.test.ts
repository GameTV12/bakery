import { asc, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { bakeRunOverrides, categories, payments, products, reservationItems, reservations, settings, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import {
  cancelReservation,
  createReservation,
  getReservation,
  type NewReservation,
  pickUpReservation,
} from "@/reservations/service";
import { insertReservation } from "../../tests/support/reservation-rows";
import { type FakeCard, type FakeSession, createFakeCard } from "./stripe-fake";
import {
  confirmCardPayment,
  earliestCutoff,
  markRefundFailed,
  recordPayment,
  refundReservation,
  startCardPayment,
} from "./service";

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00"; // Tuesday
const PICKUP = { date: "2026-12-02", time: "15:00" };

let rohlik: number; // 4,50 Kč
let dort: number; // 250 Kč: ten of them are exactly 2,500 Kč
let at14_99: number;
let at15: number;
/** Only the 06:00 run, Cutoff 12 hours before: 2026-12-01 18:00 for a bake on 2026-12-02. */
let early: number;
/** Only the 14:30 run, Cutoff 2 hours before: 2026-12-02 12:30. */
let late: number;

async function addProduct(slug: string, priceMinor: number, runs: { ovenTime: string; cutoffHours: number }[]) {
  const [row] = await db
    .insert(products)
    .values({
      slug,
      categoryId: (await db.select().from(categories))[0].id,
      name: { cs: slug },
      description: { cs: "" },
      priceMinor,
    })
    .returning({ id: products.id });
  await db
    .insert(standardSchedule)
    .values(runs.map((run) => ({ productId: row.id, weekdays: [1, 2, 3, 4, 5, 6, 7], counterStock: 1000, ...run })));
  return row.id;
}

beforeAll(async () => {
  await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } });
  const both = [
    { ovenTime: "06:00", cutoffHours: 12 },
    { ovenTime: "14:30", cutoffHours: 2 },
  ];
  rohlik = await addProduct("rohlik", 450, both);
  dort = await addProduct("dort", 25_000, both);
  at14_99 = await addProduct("at-14-99", 1499, both);
  at15 = await addProduct("at-15", 1500, both);
  early = await addProduct("early", 10_000, [{ ovenTime: "06:00", cutoffHours: 12 }]);
  late = await addProduct("late", 10_000, [{ ovenTime: "14:30", cutoffHours: 2 }]);
});

let card: FakeCard;

beforeEach(async () => {
  setNow(NOW);
  card = createFakeCard();
  await db.delete(reservations);
  await db.delete(settings);
  await db.delete(bakeRunOverrides);
});

afterEach(() => {
  resetClock();
  vi.restoreAllMocks();
});

function request(lines: NewReservation["lines"], overrides: Partial<NewReservation> = {}): NewReservation {
  return { channel: "web", name: "Jana Nováková", phone: "777 123 456", note: "", lines, pickup: PICKUP, ...overrides };
}

async function book(lines: NewReservation["lines"], overrides: Partial<NewReservation> = {}) {
  const result = await createReservation(db, request(lines, overrides));
  if (result.kind !== "created") throw new Error(`Expected created, got ${JSON.stringify(result)}`);
  return result;
}

/** A Reservation of 2,500 Kč: a Guest's is pending. */
const bigBooking = (overrides: Partial<NewReservation> = {}) => book([{ productId: dort, quantity: 10 }], overrides);
const smallBooking = (overrides: Partial<NewReservation> = {}) => book([{ productId: rohlik, quantity: 4 }], overrides); // 18 Kč

async function idOf(accessToken: string): Promise<number> {
  const [row] = await db.select({ id: reservations.id }).from(reservations).where(eq(reservations.accessToken, accessToken));
  return row.id;
}

/** Starts the payment, lets the customer pay and sends the success page's confirmation. */
async function payNow(accessToken: string) {
  const started = await startCardPayment(db, card, accessToken, "cs");
  if (started.kind !== "redirect") throw new Error(`Expected redirect, got ${started.kind}`);
  const session = card.sessions.at(-1)!;
  card.pay(session.id);
  await confirmCardPayment(db, card, accessToken, session.id);
  return session;
}

const stored = () => db.select().from(payments).orderBy(asc(payments.id));
const refundCalls = () => card.calls.filter((call) => call.method === "refund");

describe("paying by card", () => {
  it("makes a pending Reservation of 2,500 Kč confirmed and paid", async () => {
    const booking = await bigBooking();
    expect(booking.status).toBe("pending");

    await payNow(booking.accessToken);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid", totalMinor: 250_000 });
    expect(await stored()).toMatchObject([{ amountMinor: 250_000, method: "card", refundDue: false, refundId: null }]);
  });

  it("confirms the Reservation of a Customer with two No-shows once it is paid", async () => {
    const catalog = { rohlik, kolac: dort };
    await insertReservation(db, catalog, { pickupDate: "2026-11-20", phone: "+420777123456" });
    await insertReservation(db, catalog, { pickupDate: "2026-11-21", phone: "+420777123456" });
    const booking = await smallBooking();
    expect(booking.status).toBe("pending");

    await payNow(booking.accessToken);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });

  it("asks a Customer above 2,500 Kč to call and creates nothing", async () => {
    const result = await createReservation(db, request([{ productId: dort, quantity: 11 }]));
    expect(result).toEqual({ kind: "call_us" });
    expect(await db.select().from(reservations)).toEqual([]);
  });

  it("keeps a confirmed Reservation confirmed and marks it paid", async () => {
    const booking = await smallBooking();
    expect(booking.status).toBe("confirmed");
    await payNow(booking.accessToken);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });

  it("records a payment once however often it is delivered, also at the same moment", async () => {
    const booking = await bigBooking();
    const session = await payNow(booking.accessToken);
    const payment = {
      method: "card" as const,
      externalId: session.id,
      reservationId: session.reservationId,
      amountMinor: 250_000,
      paymentIntentId: session.paymentIntentId,
    };

    await Promise.all([recordPayment(db, card, payment), recordPayment(db, card, payment)]);
    await recordPayment(db, card, payment);

    expect(await stored()).toHaveLength(1);
    expect(refundCalls()).toHaveLength(0);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });

  it("refunds a second payment of the same Reservation and leaves it paid", async () => {
    const booking = await bigBooking();
    const first = await payNow(booking.accessToken);
    // The Customer had a second payment page open in another tab.
    const second = await otherSession(first.reservationId, 250_000);
    card.pay(second.id);

    await recordSession(second);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
    const rows = await stored();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ externalId: first.id, refundedAt: null });
    expect(rows[1]).toMatchObject({ externalId: second.id, refundDue: true, refundId: expect.stringMatching(/^re_/) });
    expect(card.refunds).toHaveLength(1);
  });

  /**
   * What the webhook does with a paid session: records it. The success page does not for a session that is not the one stored
   * on the Reservation (see "the success page's check").
   */
  const recordSession = (session: FakeSession) =>
    recordPayment(db, card, {
      method: "card",
      externalId: session.id,
      reservationId: session.reservationId,
      amountMinor: session.amountMinor,
      paymentIntentId: session.paymentIntentId,
    });

  /** A session that does not come from `startCardPayment`: a second tab, or an amount that is not the total. */
  async function otherSession(reservationId: number, amountMinor: number) {
    const created = await card.createCheckout({
      reservationId,
      pickupCode: "R-0000",
      amountMinor,
      locale: "cs",
      successUrl: "https://x/ok",
      cancelUrl: "https://x/no",
      expiresAt: new Date(NOW),
    });
    return card.sessions.find((s) => s.id === created.id)!;
  }

  it("does not reopen a cancelled Reservation: the payment is refunded", async () => {
    const booking = await bigBooking();
    await startCardPayment(db, card, booking.accessToken, "cs");
    await cancelReservation(db, card, booking.accessToken);
    const session = card.sessions[0];
    card.pay(session.id);

    await confirmCardPayment(db, card, booking.accessToken, session.id);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "cancelled", paymentState: "refunded" });
    expect(card.refunds).toHaveLength(1);
    expect(await stored()).toMatchObject([{ refundDue: true, refundId: card.refunds[0].id }]);
  });

  it("refunds a payment whose amount is not the total, and leaves the Reservation as it was", async () => {
    const booking = await bigBooking();
    const session = await otherSession(await idOf(booking.accessToken), 100_000);
    card.pay(session.id);

    await recordSession(session);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "pending", paymentState: "refunded" });
    expect(await stored()).toMatchObject([{ refundDue: true, refundId: expect.stringMatching(/^re_/) }]);
  });

  it("gives back a card payment for a Reservation that does not exist (a reseed deleted it), and records nothing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const booking = await bigBooking();
    await startCardPayment(db, card, booking.accessToken, "cs");
    const session = card.pay(card.sessions[0].id);
    await db.delete(reservations);
    const payment = {
      method: "card" as const,
      externalId: session.id,
      reservationId: session.reservationId,
      amountMinor: session.amountMinor,
      paymentIntentId: session.paymentIntentId,
    };

    await recordPayment(db, card, payment);
    expect(await stored()).toEqual([]);
    expect(card.refunds).toMatchObject([{ paymentIntentId: session.paymentIntentId }]);
    expect(error).toHaveBeenCalled();

    // The delivery that comes again refunds again, and Stripe answers with the first refund.
    await recordPayment(db, card, payment);
    expect(card.refunds).toHaveLength(1);
  });

  it("throws when the refund for a Reservation that does not exist fails, so the webhook answers 500 and Stripe delivers it again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const booking = await bigBooking();
    await startCardPayment(db, card, booking.accessToken, "cs");
    const session = card.pay(card.sessions[0].id);
    await db.delete(reservations);
    const payment = {
      method: "card" as const,
      externalId: session.id,
      reservationId: session.reservationId,
      amountMinor: session.amountMinor,
      paymentIntentId: session.paymentIntentId,
    };

    card.failNext("refund");
    await expect(recordPayment(db, card, payment)).rejects.toThrow();
    expect(card.refunds).toEqual([]);

    await recordPayment(db, card, payment);
    expect(card.refunds).toHaveLength(1);
  });

  it("only logs a payment for a Reservation that does not exist when it has no PaymentIntent to give back", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      recordPayment(db, card, { method: "card", externalId: "cs_test_x", reservationId: 999_999, amountMinor: 5000, paymentIntentId: null }),
    ).resolves.toBeUndefined();
    expect(refundCalls()).toEqual([]);
    expect(await stored()).toEqual([]);
    expect(error).toHaveBeenCalled();
  });

  it("throws when the refund of a payment that cannot be taken fails, and the repeat of the delivery refunds it", async () => {
    const booking = await bigBooking();
    await startCardPayment(db, card, booking.accessToken, "cs");
    await cancelReservation(db, card, booking.accessToken);
    const session = card.sessions[0];
    card.pay(session.id);
    const payment = {
      method: "card" as const,
      externalId: session.id,
      reservationId: session.reservationId,
      amountMinor: session.amountMinor,
      paymentIntentId: session.paymentIntentId,
    };

    card.failNext("refund");
    await expect(recordPayment(db, card, payment)).rejects.toThrow();
    expect(await stored()).toMatchObject([{ refundDue: true, refundId: null, refundedAt: null }]);

    await recordPayment(db, card, payment);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "cancelled", paymentState: "refunded" });
    expect(card.refunds).toHaveLength(1);

    await recordPayment(db, card, payment);
    expect(refundCalls()).toHaveLength(2); // the failed call and the one that worked; the last repeat did nothing
  });
});

describe("starting a payment", () => {
  it("makes a Checkout Session in the success and cancel URLs of the Reservation and answers with its address", async () => {
    const booking = await bigBooking();

    const started = await startCardPayment(db, card, booking.accessToken, "cs");

    const [session] = card.sessions;
    expect(started).toEqual({ kind: "redirect", url: session.url });
    const [call] = card.calls;
    expect(call.params).toMatchObject({
      reservationId: session.reservationId,
      pickupCode: booking.pickupCode,
      amountMinor: 250_000,
      locale: "cs",
      successUrl: `http://localhost:3000/rezervace/${booking.accessToken}/zaplaceno?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `http://localhost:3000/rezervace/${booking.accessToken}`,
      expiresAt: new Date("2026-12-01T11:00:00+01:00"),
    });
  });

  it("offers a card only from 15 Kč", async () => {
    const under = await book([{ productId: at14_99, quantity: 1 }]);
    const exactly = await book([{ productId: at15, quantity: 1 }]);

    expect(await startCardPayment(db, card, under.accessToken, "cs")).toEqual({ kind: "not_payable" });
    expect(await startCardPayment(db, card, exactly.accessToken, "cs")).toMatchObject({ kind: "redirect" });
    expect(card.sessions).toHaveLength(1);
  });

  it("is not payable without Stripe, when it is paid, cancelled, picked up or a No-show, or unknown", async () => {
    const unpaid = await bigBooking();
    expect(await startCardPayment(db, { ...card, available: false }, unpaid.accessToken, "cs")).toEqual({ kind: "not_payable" });
    expect(await startCardPayment(db, card, "nonsense", "cs")).toEqual({ kind: "not_payable" });
    expect(await startCardPayment(db, card, "7f1c4b9e-5a3d-4c8e-9b2a-1d6e8f0a2b3c", "cs")).toEqual({ kind: "not_payable" });

    const paid = await bigBooking();
    await payNow(paid.accessToken);
    expect(await startCardPayment(db, card, paid.accessToken, "cs")).toEqual({ kind: "not_payable" });

    const cancelled = await bigBooking();
    await cancelReservation(db, card, cancelled.accessToken);
    expect(await startCardPayment(db, card, cancelled.accessToken, "cs")).toEqual({ kind: "not_payable" });

    const pickedUp = await bigBooking();
    await pickUpReservation(db, await idOf(pickedUp.accessToken));
    expect(await startCardPayment(db, card, pickedUp.accessToken, "cs")).toEqual({ kind: "not_payable" });

    setNow("2026-12-03T10:00:00+01:00"); // the pickup day has closed: the unpaid one is a No-show
    expect(await startCardPayment(db, card, unpaid.accessToken, "cs")).toEqual({ kind: "not_payable" });
  });

  it("gives the same page again while the session is open, and a new one once it has run out", async () => {
    const booking = await bigBooking();
    const first = await startCardPayment(db, card, booking.accessToken, "cs");
    const again = await startCardPayment(db, card, booking.accessToken, "cs");

    expect(again).toEqual(first);
    expect(card.sessions).toHaveLength(1);

    card.expire(card.sessions[0].id);
    const renewed = await startCardPayment(db, card, booking.accessToken, "cs");

    expect(card.sessions).toHaveLength(2);
    expect(renewed).toEqual({ kind: "redirect", url: card.sessions[1].url });
  });

  it("records the payment of a session that was paid before the click, and answers that it is paid", async () => {
    const booking = await bigBooking();
    await startCardPayment(db, card, booking.accessToken, "cs");
    card.pay(card.sessions[0].id);

    expect(await startCardPayment(db, card, booking.accessToken, "cs")).toEqual({ kind: "paid" });

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
    expect(card.sessions).toHaveLength(1);
  });

  it("makes one session for two clicks at the same moment", async () => {
    const booking = await bigBooking();

    const [one, two] = await Promise.all([
      startCardPayment(db, card, booking.accessToken, "cs"),
      startCardPayment(db, card, booking.accessToken, "cs"),
    ]);

    expect(one).toEqual(two);
    expect(card.sessions).toHaveLength(1);
  });

  it("rejects when Stripe fails, and a later click works", async () => {
    const booking = await bigBooking();
    card.failNext("createCheckout");
    await expect(startCardPayment(db, card, booking.accessToken, "cs")).rejects.toThrow();
    expect(await startCardPayment(db, card, booking.accessToken, "cs")).toMatchObject({ kind: "redirect" });
  });
});

describe("the success page's check", () => {
  it("does not ask Stripe about something that is not a session id or a token of a Reservation", async () => {
    const booking = await bigBooking();
    for (const sessionId of ["", "abc", "cs_", "cs_test/../x", `cs_${"a".repeat(201)}`]) {
      await confirmCardPayment(db, card, booking.accessToken, sessionId);
    }
    await confirmCardPayment(db, card, "nonsense", "cs_test_abc");
    await confirmCardPayment(db, card, "7f1c4b9e-5a3d-4c8e-9b2a-1d6e8f0a2b3c", "cs_test_abc");
    expect(card.calls).toEqual([]);
  });

  it("does not ask Stripe about a well-formed session id that is not the one stored on the Reservation", async () => {
    const booking = await bigBooking();
    const other = await bigBooking();
    // Before any payment was started: nothing is stored, so nothing can match.
    await confirmCardPayment(db, card, booking.accessToken, "cs_test_unknown");
    await startCardPayment(db, card, booking.accessToken, "cs");
    await startCardPayment(db, card, other.accessToken, "cs");
    const otherSession = card.sessions[1];
    card.pay(otherSession.id);
    card.calls.length = 0;

    await confirmCardPayment(db, card, booking.accessToken, "cs_test_unknown");
    await confirmCardPayment(db, card, booking.accessToken, otherSession.id);

    expect(card.calls).toEqual([]);
    expect(await stored()).toEqual([]);
  });

  it("records nothing for a session that is not paid or belongs to another Reservation", async () => {
    const mine = await bigBooking();
    const other = await bigBooking();
    await startCardPayment(db, card, mine.accessToken, "cs");
    await startCardPayment(db, card, other.accessToken, "cs");
    const [mineSession, otherSession] = card.sessions;

    await confirmCardPayment(db, card, mine.accessToken, mineSession.id); // not paid yet
    card.pay(otherSession.id);
    await confirmCardPayment(db, card, mine.accessToken, otherSession.id); // somebody else's

    expect(await stored()).toEqual([]);
    expect(await getReservation(db, mine.accessToken)).toMatchObject({ status: "pending", paymentState: "unpaid" });
  });
});

describe("cancelling a paid Reservation", () => {
  /** Two items with different Cutoffs: 2026-12-01 18:00 (early) and 2026-12-02 12:30 (late). */
  async function paidWithTwoCutoffs() {
    const booking = await book([
      { productId: early, quantity: 1 },
      { productId: late, quantity: 1 },
    ]);
    await payNow(booking.accessToken);
    return booking;
  }

  it("refunds once when it is cancelled one minute before the earliest Cutoff", async () => {
    const booking = await paidWithTwoCutoffs();
    setNow("2026-12-01T17:59:00+01:00");

    expect(await cancelReservation(db, card, booking.accessToken)).toBe(true);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "cancelled", paymentState: "refunded" });
    expect(card.refunds).toHaveLength(1);
    expect(await stored()).toMatchObject([{ refundDue: true, refundId: card.refunds[0].id }]);
  });

  it.each(["2026-12-01T18:00:00+01:00", "2026-12-01T18:01:00+01:00"])("does not refund at %s, and the payment stays paid", async (at) => {
    const booking = await paidWithTwoCutoffs();
    setNow(at);

    expect(await cancelReservation(db, card, booking.accessToken)).toBe(true);

    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "cancelled", paymentState: "paid" });
    expect(refundCalls()).toHaveLength(0);
  });

  it("refunds once however often, and however many at once, it is cancelled", async () => {
    const booking = await paidWithTwoCutoffs();
    setNow("2026-12-01T17:00:00+01:00");

    const results = await Promise.all([
      cancelReservation(db, card, booking.accessToken),
      cancelReservation(db, card, booking.accessToken),
      cancelReservation(db, card, booking.accessToken),
    ]);
    expect(await cancelReservation(db, card, booking.accessToken)).toBe(false);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(refundCalls()).toHaveLength(1);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "refunded" });
  });

  it("cancels anyway when the refund fails, keeps the payment as paid, and Staff refund it by hand", async () => {
    const booking = await paidWithTwoCutoffs();
    setNow("2026-12-01T17:00:00+01:00");
    vi.spyOn(console, "error").mockImplementation(() => {});
    card.failNext("refund");

    expect(await cancelReservation(db, card, booking.accessToken)).toBe(true);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "cancelled", paymentState: "paid" });

    const [{ id }] = await db.select().from(reservations);
    expect(await refundReservation(db, card, id)).toMatchObject({ kind: "changed", pickupDate: "2026-12-02" });
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "refunded" });
    expect(card.refunds).toHaveLength(1);
  });

  it("cancels an unpaid Reservation without any refund", async () => {
    const booking = await bigBooking();
    expect(await cancelReservation(db, card, booking.accessToken)).toBe(true);
    expect(card.calls).toEqual([]);
  });

  it("refunds when the Cutoff of an item cannot be found: no limit is known", async () => {
    const booking = await smallBooking();
    await payNow(booking.accessToken);
    await db.update(reservationItems).set({ ovenTime: "11:00" });

    expect(await cancelReservation(db, card, booking.accessToken)).toBe(true);
    expect(card.refunds).toHaveLength(1);
  });
});

describe("the earliest Cutoff", () => {
  it("is the earliest of the items' runs, with the day's own Cutoff hours", async () => {
    const items = [
      { productId: early, bakeDate: "2026-12-02", ovenTime: "06:00" },
      { productId: late, bakeDate: "2026-12-02", ovenTime: "14:30" },
    ];
    expect(await earliestCutoff(db, items)).toEqual(new Date("2026-12-01T18:00:00+01:00"));

    await db.insert(bakeRunOverrides).values({ productId: early, bakeDate: "2026-12-02", ovenTime: "06:00", counterStock: 5, cutoffHours: 4 });
    expect(await earliestCutoff(db, items)).toEqual(new Date("2026-12-02T02:00:00+01:00"));
  });

  it("is null for an item without a run", async () => {
    expect(await earliestCutoff(db, [{ productId: early, bakeDate: "2026-12-02", ovenTime: "10:00" }])).toBeNull();
  });
});

describe("refunding by hand", () => {
  async function paidAndCancelledAfterCutoff() {
    const booking = await book([{ productId: early, quantity: 1 }]);
    await payNow(booking.accessToken);
    setNow("2026-12-01T19:00:00+01:00");
    await cancelReservation(db, card, booking.accessToken);
    const [row] = await db.select().from(reservations);
    return { booking, id: row.id };
  }

  it("gives the money back after the Cutoff, once", async () => {
    const { booking, id } = await paidAndCancelledAfterCutoff();

    expect(await refundReservation(db, card, id)).toEqual({ kind: "changed", pickupDate: "2026-12-02" });
    expect(await refundReservation(db, card, id)).toEqual({ kind: "unchanged", pickupDate: "2026-12-02" });

    expect(card.refunds).toHaveLength(1);
    expect(refundCalls()).toHaveLength(1);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "refunded" });
  });

  it("does the same when two Staff click at once", async () => {
    const { id } = await paidAndCancelledAfterCutoff();
    await Promise.all([refundReservation(db, card, id), refundReservation(db, card, id)]);
    expect(refundCalls()).toHaveLength(1);
  });

  it("refuses while the Reservation is open, and for one that is not paid or does not exist", async () => {
    const open = await bigBooking();
    await payNow(open.accessToken);
    const unpaid = await insertReservation(db, { rohlik, kolac: dort }, { status: "cancelled" });

    expect(await refundReservation(db, card, await idOf(open.accessToken))).toMatchObject({ kind: "unchanged" });
    expect(await refundReservation(db, card, unpaid)).toMatchObject({ kind: "unchanged" });
    expect(await refundReservation(db, card, 999_999)).toEqual({ kind: "not_found" });
    expect(refundCalls()).toEqual([]);
  });

  it("refunds a Reservation that was picked up, and one whose day has closed", async () => {
    const pickedUp = await bigBooking();
    await payNow(pickedUp.accessToken);
    const noShow = await bigBooking({ phone: "608 000 000" });
    await payNow(noShow.accessToken);
    await pickUpReservation(db, await idOf(pickedUp.accessToken));
    setNow("2026-12-03T10:00:00+01:00");

    for (const row of await db.select().from(reservations).orderBy(asc(reservations.id))) {
      expect(await refundReservation(db, card, row.id)).toMatchObject({ kind: "changed" });
    }
    expect(card.refunds).toHaveLength(2);
  });

  it("answers unchanged when Stripe fails, and the button works again later", async () => {
    const { id } = await paidAndCancelledAfterCutoff();
    vi.spyOn(console, "error").mockImplementation(() => {});
    card.failNext("refund");

    expect(await refundReservation(db, card, id)).toMatchObject({ kind: "unchanged" });
    expect(await refundReservation(db, card, id)).toMatchObject({ kind: "changed" });
    expect(card.refunds).toHaveLength(1);
  });
});

describe("a refund that failed later", () => {
  it("makes the payment paid again so that Staff can refund it, and does so once however often Stripe says it", async () => {
    const booking = await book([{ productId: early, quantity: 1 }]);
    await payNow(booking.accessToken);
    setNow("2026-12-01T17:00:00+01:00");
    await cancelReservation(db, card, booking.accessToken);
    const [{ refundId }] = await stored();
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ paymentState: "refunded" });

    await markRefundFailed(db, refundId!);
    await markRefundFailed(db, refundId!);
    await markRefundFailed(db, "re_unknown");

    expect(await stored()).toMatchObject([{ refundDue: false, refundId: null, refundedAt: null }]);
    expect(await getReservation(db, booking.accessToken)).toMatchObject({ status: "cancelled", paymentState: "paid" });
    const [{ id }] = await db.select().from(reservations);
    expect(await refundReservation(db, card, id)).toMatchObject({ kind: "changed" });
  });
});
