import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, reservations, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { confirmCardPayment, startCardPayment } from "@/payments/service";
import { type FakeCard, createFakeCard } from "@/payments/stripe-fake";
import { cancelReservation, createReservation, getReservation } from "@/reservations/service";
import { staffCookie } from "../../../../../../../tests/support/staff";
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
});

/** A paid Reservation, cancelled after its Cutoff (no automatic refund). */
async function paidAndCancelledLate() {
  const result = await createReservation(db, {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId: dort, quantity: 10 }],
    pickup: { date: "2026-12-02", time: "12:00" },
  });
  if (result.kind !== "created") throw new Error("not created");
  await startCardPayment(db, card, result.accessToken, "cs");
  await confirmCardPayment(db, card, result.accessToken, card.pay(card.sessions[0].id).id);
  setNow("2026-12-01T19:00:00+01:00");
  await cancelReservation(db, card, result.accessToken);
  const [row] = await db.select().from(reservations);
  return { accessToken: result.accessToken, id: row.id };
}

async function refund(id: string, cookie?: string) {
  return POST(new NextRequest(`http://localhost/api/staff/reservations/${id}/refund`, { method: "POST", headers: cookie ? { cookie } : {} }), {
    params: Promise.resolve({ id }),
  });
}

describe("POST /api/staff/reservations/[id]/refund", () => {
  it("gives the money back and sends Staff to the day on the desk", async () => {
    const { accessToken, id } = await paidAndCancelledLate();

    const response = await refund(String(id), await staffCookie());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/staff?den=2026-12-02");
    expect(await getReservation(db, accessToken)).toMatchObject({ paymentState: "refunded" });
    expect(card.refunds).toHaveLength(1);
  });

  it("does nothing a second time, and answers 404 for an unknown Reservation", async () => {
    const { id } = await paidAndCancelledLate();
    const cookie = await staffCookie();

    await refund(String(id), cookie);
    expect((await refund(String(id), cookie)).status).toBe(303);
    expect((await refund("999999", cookie)).status).toBe(404);
    expect((await refund("abc", cookie)).status).toBe(404);

    expect(card.refunds).toHaveLength(1);
  });

  it("answers 401 without a Staff session and refunds nothing", async () => {
    const { id } = await paidAndCancelledLate();
    expect((await refund(String(id))).status).toBe(401);
    expect(card.refunds).toEqual([]);
  });
});
