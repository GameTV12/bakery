import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, rateLimitHits, reservations, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { type FakeCard, createFakeCard } from "@/payments/stripe-fake";
import { createReservation } from "@/reservations/service";
import { POST } from "./route";

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";

let dort: number;
let rohlik: number;
let card: FakeCard;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const values = { categoryId: category.id, description: { cs: "" } };
  [{ id: dort }, { id: rohlik }] = await db
    .insert(products)
    .values([
      { ...values, slug: "dort", name: { cs: "Dort" }, priceMinor: 25_000 },
      { ...values, slug: "rohlik", name: { cs: "Rohlík" }, priceMinor: 450 },
    ])
    .returning({ id: products.id });
  await db
    .insert(standardSchedule)
    .values([dort, rohlik].map((productId) => ({ productId, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 1000 })));
});

beforeEach(async () => {
  setNow(NOW);
  card = createFakeCard();
  overrideServices({ card });
  await db.delete(reservations);
  await db.delete(rateLimitHits);
});

afterEach(() => {
  resetServices();
  resetClock();
  vi.restoreAllMocks();
});

async function booking(productId = dort, quantity = 10) {
  const result = await createReservation(db, {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId, quantity }],
    pickup: { date: "2026-12-02", time: "12:00" },
  });
  if (result.kind !== "created") throw new Error("not created");
  return result.accessToken;
}

function post(body: BodyInit, headers: Record<string, string> = {}) {
  return POST(new NextRequest("http://localhost/api/payments/card", { method: "POST", body, headers: { "x-forwarded-for": "203.0.113.9", ...headers } }));
}
const asJson = (token: unknown) => post(JSON.stringify({ token }), { "content-type": "application/json" });
const asForm = (token: string) => {
  const form = new FormData();
  form.set("token", token);
  return post(form);
};

describe("POST /api/payments/card", () => {
  it("answers with the address of the Stripe page, for a form and for JSON", async () => {
    const token = await booking();

    const fromForm = await asForm(token);
    const fromJson = await asJson(token);

    expect(fromForm.status).toBe(200);
    expect(await fromForm.json()).toEqual({ url: card.sessions[0].url });
    expect(await fromJson.json()).toEqual({ url: card.sessions[0].url });
    expect(card.sessions).toHaveLength(1);
  });

  it("sends the Customer back to the confirmation page when nothing can be paid", async () => {
    const small = await booking(rohlik, 2); // 9 Kč
    const paid = await booking();
    await asJson(paid);
    card.pay(card.sessions[0].id);
    await asJson(paid); // records it

    for (const token of [small, paid, "7f1c4b9e-5a3d-4c8e-9b2a-1d6e8f0a2b3c"]) {
      const response = await asJson(token);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ url: `/rezervace/${token}` });
    }
  });

  it("answers 502 failed when Stripe fails", async () => {
    const token = await booking();
    card.failNext("createCheckout");
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await asJson(token);

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "failed" });
  });

  it("answers 400 for a token that is missing, not a string or not shaped like one", async () => {
    for (const response of [await asJson("abc"), await asJson(7), await asJson(null), await post("not json", { "content-type": "application/json" }), await post(new FormData())]) {
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "bad_request" });
    }
    expect(card.calls).toEqual([]);
  });

  it("answers 429 for the 11th attempt from one address within an hour", async () => {
    const token = await booking();
    for (let attempt = 0; attempt < 10; attempt++) expect((await asJson(token)).status).toBe(200);

    const response = await asJson(token);

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "rate_limited" });
  });
});
