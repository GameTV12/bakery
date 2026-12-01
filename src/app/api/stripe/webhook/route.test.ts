import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { categories, payments, products, reservations, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { type FakeCard, createFakeCard } from "@/payments/stripe-fake";
import { cancelReservation, createReservation, getReservation } from "@/reservations/service";
import { eventOf, paidEvent, refundFailedEvent, sign } from "../../../../../tests/support/stripe";
import { POST } from "./route";

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";

let dort: number;
let card: FakeCard;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  [{ id: dort }] = await db
    .insert(products)
    .values({ slug: "dort", categoryId: category.id, name: { cs: "Dort" }, description: { cs: "" }, priceMinor: 25_000 })
    .returning({ id: products.id });
  await db
    .insert(standardSchedule)
    .values({ productId: dort, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 1000 });
});

beforeEach(async () => {
  setNow(NOW);
  card = createFakeCard();
  overrideServices({ card });
  await db.delete(reservations);
});

afterEach(() => {
  resetServices();
  resetClock();
  vi.restoreAllMocks();
});

/** A pending Reservation of 2,500 Kč and a Checkout Session of it, not paid yet. */
async function booking() {
  const result = await createReservation(db, {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId: dort, quantity: 10 }],
    pickup: { date: "2026-12-02", time: "12:00" },
  });
  if (result.kind !== "created") throw new Error("not created");
  const [row] = await db.select().from(reservations);
  const { id } = await card.createCheckout({
    reservationId: row.id,
    pickupCode: result.pickupCode,
    amountMinor: 250_000,
    locale: "cs",
    successUrl: "https://x/ok",
    cancelUrl: "https://x/no",
    expiresAt: new Date(NOW),
  });
  const session = card.pay(id);
  const fields = { id, reservationId: row.id, amountMinor: 250_000, paymentIntentId: session.paymentIntentId };
  return { accessToken: result.accessToken, fields };
}

function deliver(signed: { body: string; signature: string | null }) {
  const headers: Record<string, string> = signed.signature ? { "stripe-signature": signed.signature } : {};
  return POST(new NextRequest("http://localhost/api/stripe/webhook", { method: "POST", body: signed.body, headers }));
}

const stored = () => db.select().from(payments);

describe("POST /api/stripe/webhook", () => {
  it("marks the Reservation paid and confirmed for a valid event", async () => {
    const { accessToken, fields } = await booking();

    const response = await deliver(paidEvent(fields));

    expect(response.status).toBe(200);
    expect(await getReservation(db, accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
    expect(await stored()).toHaveLength(1);
  });

  it("also takes checkout.session.async_payment_succeeded", async () => {
    const { accessToken, fields } = await booking();
    expect((await deliver(paidEvent(fields, { type: "checkout.session.async_payment_succeeded" }))).status).toBe(200);
    expect(await getReservation(db, accessToken)).toMatchObject({ paymentState: "paid" });
  });

  it("answers 400 and changes nothing for a missing, wrong, malformed or old signature", async () => {
    const { accessToken, fields } = await booking();
    const good = paidEvent(fields);
    const tooOld = paidEvent(fields, { at: new Date("2026-12-01T09:50:00+01:00") });

    for (const bad of [
      { body: good.body, signature: null },
      { body: good.body, signature: "t=1,v1=00" },
      paidEvent(fields, { secret: "whsec_someone_else" }),
      { body: good.body.replace("250000", "1500"), signature: good.signature },
      tooOld,
    ]) {
      const response = await deliver(bad);
      expect(response.status).toBe(400);
    }

    expect(await stored()).toEqual([]);
    expect(await getReservation(db, accessToken)).toMatchObject({ status: "pending", paymentState: "unpaid" });
  });

  it("records one payment for an event that is delivered twice, and for two at once", async () => {
    const { accessToken, fields } = await booking();
    const signed = paidEvent(fields);

    const answers = await Promise.all([deliver(signed), deliver(signed), deliver(signed)]);
    answers.push(await deliver(signed));

    expect(answers.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(await stored()).toHaveLength(1);
    expect(card.calls.filter((call) => call.method === "refund")).toEqual([]);
    expect(await getReservation(db, accessToken)).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });

  it("does not reopen a cancelled Reservation: it stays cancelled and the money goes back", async () => {
    const { accessToken, fields } = await booking();
    await cancelReservation(db, card, accessToken);

    expect((await deliver(paidEvent(fields))).status).toBe(200);

    expect(await getReservation(db, accessToken)).toMatchObject({ status: "cancelled", paymentState: "refunded" });
    expect(card.refunds).toHaveLength(1);
  });

  it("answers 200 and does nothing for other types and for sessions that do not belong to a Reservation", async () => {
    const { accessToken, fields } = await booking();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const answers = [
      await deliver(sign(eventOf("customer.created", { id: "cus_1", object: "customer" }))),
      await deliver(paidEvent({ ...fields, reservationId: null })),
      await deliver(paidEvent({ ...fields, paymentStatus: "unpaid" })),
      await deliver(paidEvent({ ...fields, currency: "eur" })),
      await deliver(paidEvent({ ...fields, reservationId: 999_999 })),
    ];

    expect(answers.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await getReservation(db, accessToken)).toMatchObject({ status: "pending", paymentState: "unpaid" });
  });

  it("answers 500 when the refund of a payment it cannot take fails, and the repeat refunds it", async () => {
    const { accessToken, fields } = await booking();
    await cancelReservation(db, card, accessToken);
    const signed = paidEvent(fields);
    vi.spyOn(console, "error").mockImplementation(() => {});
    card.failNext("refund");

    expect((await deliver(signed)).status).toBe(500);
    expect(await getReservation(db, accessToken)).toMatchObject({ paymentState: "paid" });

    expect((await deliver(signed)).status).toBe(200);
    expect(await getReservation(db, accessToken)).toMatchObject({ status: "cancelled", paymentState: "refunded" });
    expect(card.refunds).toHaveLength(1);
  });

  it("makes a payment paid again when Stripe says its refund failed", async () => {
    const { accessToken, fields } = await booking();
    await deliver(paidEvent(fields));
    await cancelReservation(db, card, accessToken);
    expect(await getReservation(db, accessToken)).toMatchObject({ paymentState: "refunded" });

    expect((await deliver(refundFailedEvent(card.refunds[0].id))).status).toBe(200);

    expect(await getReservation(db, accessToken)).toMatchObject({ status: "cancelled", paymentState: "paid" });
  });
});
