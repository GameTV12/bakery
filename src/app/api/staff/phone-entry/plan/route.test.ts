import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { staffCookie } from "../../../../../../tests/support/staff";
import { POST } from "./route";

// One smoke test: the route is a thin wrapper over planDraft, whose rules are tested in
// src/phone-entry/plan.test.ts. Who may call it is tested in src/staff/route-protection.test.ts.

const db = getDb();
let roll: number;
let cookie: string;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  [{ id: roll }] = await db
    .insert(products)
    .values({ slug: "rohlik", categoryId: category.id, name: { cs: "Rohlík" }, description: { cs: "" }, priceMinor: 450 })
    .returning({ id: products.id });
  await db.insert(standardSchedule).values([
    { productId: roll, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 120 },
    { productId: roll, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "14:30", cutoffHours: 2, counterStock: 60 },
  ]);
  cookie = await staffCookie();
});

beforeEach(() => setNow("2026-12-01T10:00:00+01:00"));
afterEach(() => resetClock());

const plan = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/staff/phone-entry/plan", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json", cookie },
    }),
  );

describe("POST /api/staff/phone-entry/plan", () => {
  it("answers with the plan of the draft: when everything is ready, and a note for every line", async () => {
    const response = await plan({ lines: [{ productId: roll, quantity: 100 }], pickup: { date: "2026-12-01", time: "12:00" } });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      pickup: { date: "2026-12-01", time: "12:00" },
      earliest: "dnes v 14:30",
      setBy: null,
      lines: [{ productId: roll, ok: false, note: "V tento čas jen 60 ks, celé množství nejdříve dnes v 14:30" }],
      options: { today: "2026-12-01" },
    });
  });

  it.each([
    ["not JSON", "this is not json"],
    ["null", null],
    ["no lines", { pickup: null }],
    ["a quantity of 0", { lines: [{ productId: 1, quantity: 0 }], pickup: null }],
    ["a pickup that is not a date", { lines: [], pickup: { date: "zítra", time: "09:00" } }],
  ])("answers 400 for %s", async (_label, body) => {
    const response = await plan(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "bad_request" });
  });
});
