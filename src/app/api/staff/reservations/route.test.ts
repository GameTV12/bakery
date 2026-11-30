import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, reservationItems, reservations, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { listDay } from "@/reservations/desk";
import { staffCookie } from "../../../../../tests/support/staff";
import { POST } from "./route";

// One smoke test and the status mapping: the route is a thin wrapper over createReservation, whose rules (the limits
// Staff skip, the availability, the validation) are tested at the service in src/reservations/service.test.ts.
// Who may call it is tested in src/staff/route-protection.test.ts.

const db = getDb();
const PICKUP = { date: "2026-12-02", time: "12:00" };
let cake: number; // 250 Kč, 1000 on the counter
let scarce: number; // 1 Kč, Counter Stock 11: after the Cutoff Reservations may take 5 of it
let cookie: string;

async function addProduct(slug: string, priceMinor: number, counterStock: number) {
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
  await db.insert(standardSchedule).values([
    { productId: row.id, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock },
    { productId: row.id, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "14:30", cutoffHours: 2, counterStock },
  ]);
  return row.id;
}

beforeAll(async () => {
  await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } });
  cake = await addProduct("kolac", 25_000, 1000);
  scarce = await addProduct("scarce", 100, 11);
  cookie = await staffCookie();
});

beforeEach(async () => {
  setNow("2026-12-01T10:00:00+01:00");
  await db.delete(reservationItems);
  await db.delete(reservations);
});

afterEach(() => resetClock());

const body = (over: Record<string, unknown> = {}) => ({
  name: "Jana Nováková",
  phone: "777 123 456",
  note: "",
  lines: [{ productId: cake, quantity: 20 }],
  pickup: PICKUP,
  ...over,
});

const create = (payload: unknown) =>
  POST(
    new NextRequest("http://localhost/api/staff/reservations", {
      method: "POST",
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
      headers: { "content-type": "application/json", cookie },
    }),
  );

describe("POST /api/staff/reservations", () => {
  it("creates a Reservation of 5,000 Kč as confirmed by phone, and answers with the screen to go to", async () => {
    const response = await create(body({ note: "Zavolat před výdejem" }));

    expect(response.status).toBe(200);
    const [row] = await listDay(db, PICKUP.date);
    expect(await response.json()).toEqual({ url: `/staff/telefon?hotovo=${row.id}` });
    expect(row).toMatchObject({
      status: "confirmed",
      channel: "phone",
      name: "Jana Nováková",
      phone: "+420777123456",
      phoneVerifiedBy: "staff",
      note: "Zavolat před výdejem",
      pickupTime: "12:00",
      totalMinor: 500_000,
    });
  });

  it("answers 409 when the pieces are gone", async () => {
    // The 06:00 run is past its Cutoff on the same day: Reservations may take 5 pieces of "scarce".
    const response = await create(body({ lines: [{ productId: scarce, quantity: 6 }], pickup: { date: "2026-12-01", time: "12:00" } }));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(await listDay(db, "2026-12-01")).toEqual([]);
  });

  it("answers 422 with the fields that are wrong", async () => {
    const response = await create(body({ name: "  ", phone: "123", note: "x".repeat(501) }));

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "invalid", fields: ["name", "phone", "note"] });
  });

  it("answers 422 for no lines, and creates nothing", async () => {
    const response = await create(body({ lines: [] }));

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "invalid", fields: ["lines"] });
    expect(await listDay(db, PICKUP.date)).toEqual([]);
  });

  it("answers 422 for a pickup that is missing altogether", async () => {
    const { name, phone, note, lines } = body();

    const response = await create({ name, phone, note, lines });

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "invalid", fields: ["pickup"] });
  });

  it.each([
    ["not JSON", "this is not json"],
    ["null", null],
    ["a list", []],
    ["a name that is not text", body({ name: 5 })],
    ["a phone that is not text", body({ phone: null })],
    ["a note that is not text", body({ note: {} })],
    ["lines that are not a list", body({ lines: "x" })],
    ["a line of the wrong type", body({ lines: [{ productId: "1", quantity: 1 }] })],
    ["a Product id that Postgres cannot hold", body({ lines: [{ productId: 2_147_483_648, quantity: 1 }] })],
    ["a pickup of the wrong type", body({ pickup: "2026-12-02 12:00" })],
  ])("answers 400 for %s", async (_label, payload) => {
    const response = await create(payload);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "bad_request" });
    expect(await listDay(db, PICKUP.date)).toEqual([]);
  });
});
