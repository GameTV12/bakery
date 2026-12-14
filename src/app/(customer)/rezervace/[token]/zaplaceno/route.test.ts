import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, reservations, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { startCardPayment } from "@/payments/service";
import { type FakeCard, createFakeCard } from "@/payments/stripe-fake";
import { createReservation, getReservation } from "@/reservations/service";
import { GET } from "./route";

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
  return result.accessToken;
}

const visit = (token: string, query = "") =>
  GET(new NextRequest(`http://localhost/rezervace/${token}/zaplaceno${query}`), { params: Promise.resolve({ token }) });

describe("GET /rezervace/[token]/zaplaceno", () => {
  it("checks the session with Stripe, records the payment and sends the Customer to the confirmation page", async () => {
    const token = await booking();
    await startCardPayment(db, card, token, "cs");
    const session = card.pay(card.sessions[0].id);

    const response = await visit(token, `?session_id=${session.id}`);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`/rezervace/${token}`);
    expect(await getReservation(db, token)).toMatchObject({ status: "confirmed", paymentState: "paid" });
  });

  it("is a 404 for a token that is not one", async () => {
    expect((await visit("abc", "?session_id=cs_test_1")).status).toBe(404);
    expect(card.calls).toEqual([]);
  });

  it("still sends the Customer to the page when the session is missing, rubbish or not paid, and records nothing", async () => {
    const token = await booking();
    await startCardPayment(db, card, token, "cs");

    for (const query of ["", "?session_id=", "?session_id=x", "?session_id=cs_test_unknown", `?session_id=${card.sessions[0].id}`]) {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await visit(token, query);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(`/rezervace/${token}`);
    }

    expect(await getReservation(db, token)).toMatchObject({ status: "pending", paymentState: "unpaid" });
  });

  it("answers the same when Stripe fails: the webhook will do it", async () => {
    const token = await booking();
    await startCardPayment(db, card, token, "cs");
    const session = card.pay(card.sessions[0].id);
    card.failNext("getCheckout");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await visit(token, `?session_id=${session.id}`);

    expect(response.status).toBe(303);
    expect(error).toHaveBeenCalled();
    expect(await getReservation(db, token)).toMatchObject({ paymentState: "unpaid" });
  });
});
