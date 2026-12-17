import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadAvailabilityInput } from "@/db/availability";
import { getDb } from "@/db/client";
import { lockBakeRuns } from "@/db/locks";
import { categories, products, reservationItems, reservations, settings, standardSchedule } from "@/db/schema";
import { bakePlan } from "@/bake-plan/service";
import { type Pickup, runFor } from "@/lib/availability";
import { resetClock, setNow } from "@/lib/clock";
import { listDay } from "./desk";
import { createFakeCard } from "@/payments/stripe-fake";
import { cancelReservation, createReservation, createReservations, getReservation, type NewReservation } from "./service";

const db = getDb();
const card = createFakeCard();
const NOW = "2026-12-01T10:00:00+01:00"; // Tuesday
/** Tomorrow noon: the 06:00 run's Cutoff (12 h before) is still ahead, so nothing limits the quantity. */
const PICKUP = { date: "2026-12-02", time: "12:00" };

let rohlik: number; // 4,50 Kč
let at100Kc: number;
let at50Kc: number;
let at1Kc: number;
let at250Kc: number;
let scarce: number; // 1 Kč, Counter Stock 11: after the Cutoff Reservations may take 5 of it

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
  rohlik = await addProduct("rohlik", 450, 1000);
  at100Kc = await addProduct("at-100-kc", 10_000, 1000);
  at50Kc = await addProduct("at-50-kc", 5000, 1000);
  at1Kc = await addProduct("at-1-kc", 100, 1000);
  at250Kc = await addProduct("at-250-kc", 25_000, 1000);
  scarce = await addProduct("scarce", 100, 11);
});

beforeEach(async () => {
  setNow(NOW);
  await db.delete(reservations);
  await db.delete(settings);
});

afterEach(() => resetClock());

function request(overrides: Partial<NewReservation> = {}): NewReservation {
  return {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId: rohlik, quantity: 3 }],
    pickup: PICKUP,
    ...overrides,
  };
}

async function created(input: NewReservation, options?: Parameters<typeof createReservation>[2]) {
  const result = await createReservation(db, input, options);
  if (result.kind !== "created") throw new Error(`Expected created, got ${JSON.stringify(result)}`);
  return result;
}

/** The pieces of every Reservation that is not cancelled, as the availability rules see them. */
async function reserved() {
  return (await loadAvailabilityInput(db, new Date(NOW))).reserved;
}

async function available(productId: number, pickup: Pickup) {
  return runFor(await loadAvailabilityInput(db, new Date(NOW)), productId, pickup)?.available;
}

describe("creating a Reservation", () => {
  it("creates a confirmed Reservation with its items, price and pickup", async () => {
    const result = await created(request({ note: "  Bez sezamu  " }));
    expect(result.status).toBe("confirmed");
    expect(result.pickupCode).toMatch(/^R-\d{4}$/);

    const reservation = await getReservation(db, result.accessToken);
    expect(reservation).toMatchObject({
      pickupCode: result.pickupCode,
      status: "confirmed",
      name: "Jana Nováková",
      phone: "+420777123456",
      note: "Bez sezamu",
      pickup: PICKUP,
      totalMinor: 1350,
      items: [{ productId: rohlik, name: "rohlik", quantity: 3, unitPriceMinor: 450 }],
    });
  });

  it("gives an unknown or malformed access token no Reservation", async () => {
    expect(await getReservation(db, "not-a-token")).toBeNull();
    expect(await getReservation(db, "7f1c4b9e-5a3d-4c8e-9b2a-1d6e8f0a2b3c")).toBeNull();
  });
});

describe("Guest limits", () => {
  const line = (productId: number, quantity: number) => ({ productId, quantity });

  // The Product ids exist only after beforeAll, so each row builds its lines when it runs.
  it.each([
    { label: "500 Kč and 10 pieces", lines: () => [line(at50Kc, 10)], status: "confirmed" },
    { label: "500 Kč in several lines", lines: () => [line(at100Kc, 4), line(at50Kc, 2)], status: "confirmed" },
    { label: "501 Kč", lines: () => [line(at100Kc, 5), line(at1Kc, 1)], status: "pending" },
    { label: "11 pieces of one Product", lines: () => [line(at1Kc, 11)], status: "pending" },
    { label: "2,500 Kč", lines: () => [line(at250Kc, 10)], status: "pending" },
  ])("$label is $status", async ({ lines, status }) => {
    const result = await created(request({ lines: lines() }));
    expect(result.status).toBe(status);
    expect((await getReservation(db, result.accessToken))?.status).toBe(status);
  });

  it("creates nothing above 2,500 Kč and asks the Customer to call", async () => {
    const result = await createReservation(db, request({ lines: [line(at250Kc, 10), line(at1Kc, 1)] }));
    expect(result).toEqual({ kind: "call_us" });
    expect(await reserved()).toEqual([]);
  });
});

describe("Reservations entered by Staff", () => {
  const line = (productId: number, quantity: number) => ({ productId, quantity });
  const byStaff = (overrides: Partial<NewReservation> = {}) => request({ channel: "phone", ...overrides });

  // Staff skip the limits (spec: Trust and limits), also above the 2,500 Kč where a Guest is sent to the phone.
  it.each([
    { label: "5,000 Kč (20 x 250 Kč)", lines: () => [line(at250Kc, 20)] },
    { label: "501 Kč", lines: () => [line(at100Kc, 5), line(at1Kc, 1)] },
    { label: "11 pieces of one Product", lines: () => [line(at1Kc, 11)] },
  ])("creates $label as confirmed, never pending", async ({ lines }) => {
    const result = await created(byStaff({ lines: lines() }));
    expect(result.status).toBe("confirmed");

    const reservation = await getReservation(db, result.accessToken);
    expect(reservation?.status).toBe("confirmed");
  });

  it("creates 5,000 Kč with the channel phone, and its number is verified by Staff", async () => {
    const result = await created(byStaff({ lines: [line(at250Kc, 20)] }));

    const [row] = await listDay(db, PICKUP.date);
    expect(row).toMatchObject({
      id: result.id,
      status: "confirmed",
      channel: "phone",
      phone: "+420777123456",
      phoneVerifiedBy: "staff",
      totalMinor: 500_000,
    });
  });

  it("does not verify the same number when a Guest types it on the website", async () => {
    await created(byStaff());
    await created(request({ lines: [line(at1Kc, 1)] }));

    const rows = await listDay(db, PICKUP.date);
    expect(rows.map((r) => [r.channel, r.phoneVerifiedBy])).toEqual([
      ["phone", "staff"],
      ["web", null],
    ]);
  });

  it("appears on the desk and in the Bake Plan of its pickup day", async () => {
    const result = await created(byStaff({ lines: [line(at250Kc, 20)] }));

    expect((await listDay(db, PICKUP.date)).map((r) => r.id)).toEqual([result.id]);
    const run = (await bakePlan(db, PICKUP.date)).runs.find((r) => r.productId === at250Kc && r.ovenTime === "06:00");
    expect(run).toMatchObject({ reserved: 20, counter: 1000, total: 1020 });
  });

  it("still checks the availability: the pieces that are left, and the next time and Product that fit", async () => {
    // The 06:00 run is past its Cutoff: Reservations may take 5 pieces of "scarce".
    const pickup = { date: "2026-12-01", time: "12:00" };

    const result = await createReservation(db, byStaff({ lines: [line(scarce, 6)], pickup }));

    expect(result).toEqual({ kind: "unavailable", next: { date: "2026-12-01", time: "14:30" }, productIds: [scarce] });
    expect(await reserved()).toEqual([]);
  });

  it("still validates: a phone number that is not one is invalid", async () => {
    expect(await createReservation(db, byStaff({ phone: "123" }))).toEqual({ kind: "invalid", fields: ["phone"] });
  });
});

describe("validation", () => {
  it.each([
    ["an empty name", { name: "   " }, ["name"]],
    ["a name over 100 characters", { name: "x".repeat(101) }, ["name"]],
    ["a note over 500 characters", { note: "x".repeat(501) }, ["note"]],
    ["no lines", { lines: [] }, ["lines"]],
    ["a quantity of 0", { lines: [{ productId: 1, quantity: 0 }] }, ["lines"]],
    ["the same Product twice", { lines: [{ productId: 1, quantity: 1 }, { productId: 1, quantity: 2 }] }, ["lines"]],
    ["a Product that does not exist", { lines: [{ productId: 99_999, quantity: 1 }] }, ["lines"]],
    ["a pickup that is not a date and time", { pickup: { date: "tomorrow", time: "noon" } }, ["pickup"]],
    ["an hour that does not exist", { pickup: { date: "2026-12-02", time: "99:99" } }, ["pickup"]],
    ["the time 24:00", { pickup: { date: "2026-12-02", time: "24:00" } }, ["pickup"]],
    ["a minute of 60", { pickup: { date: "2026-12-02", time: "12:60" } }, ["pickup"]],
    ["a month that does not exist", { pickup: { date: "9999-99-99", time: "12:00" } }, ["pickup"]],
    ["a day that is not in its month", { pickup: { date: "2026-02-30", time: "12:00" } }, ["pickup"]],
    ["several problems at once", { name: "", phone: "1" }, ["name", "phone"]],
  ] as const)("rejects %s and creates nothing", async (_label, change, fields) => {
    const result = await createReservation(db, request(change as Partial<NewReservation>));
    expect(result).toEqual({ kind: "invalid", fields });
    expect(await reserved()).toEqual([]);
  });

  it("keeps an empty note as no note, and a note of 500 characters", async () => {
    expect((await getReservation(db, (await created(request({ note: "  " }))).accessToken))?.note).toBeNull();
    const long = "x".repeat(500);
    expect((await getReservation(db, (await created(request({ note: long }))).accessToken))?.note).toBe(long);
  });

  it("takes the price from the Product, whatever the caller sends", async () => {
    const result = await created(request({ lines: [{ productId: at100Kc, quantity: 2, unitPriceMinor: 1 } as never] }));
    expect((await getReservation(db, result.accessToken))?.totalMinor).toBe(20_000);
  });
});

describe("phone numbers", () => {
  it.each([
    ["777 123 456", "+420777123456"],
    ["+420777123456", "+420777123456"],
    ["00420777123456", "+420777123456"],
    ["+380 50 123 4567", "+380501234567"],
  ])("stores %s as %s", async (typed, stored) => {
    const result = await created(request({ phone: typed }));
    expect((await getReservation(db, result.accessToken))?.phone).toBe(stored);
  });

  it("rejects 123", async () => {
    expect(await createReservation(db, request({ phone: "123" }))).toEqual({ kind: "invalid", fields: ["phone"] });
  });
});

describe("the Bake Run", () => {
  it("takes a 15:30 pickup from the 14:30 run, not the 06:00 one", async () => {
    const pickup = { date: "2026-12-02", time: "15:30" };
    await created(request({ lines: [{ productId: rohlik, quantity: 3 }], pickup }));

    const input = await loadAvailabilityInput(db, new Date(NOW));
    expect(runFor(input, rohlik, pickup)).toMatchObject({ ovenTime: "14:30", reservedBeforeCutoff: 3 });
    expect(runFor(input, rohlik, { date: "2026-12-02", time: "07:00" })?.reservedBeforeCutoff).toBe(0);
    expect(input.reserved).toEqual([
      expect.objectContaining({ productId: rohlik, bakeDate: "2026-12-02", ovenTime: "14:30", quantity: 3 }),
    ]);
  });
});

describe("a pickup that no longer works", () => {
  it("is offered the next time when the slot is in the past", async () => {
    const result = await createReservation(db, request({ pickup: { date: "2026-12-01", time: "09:00" } }));
    expect(result).toEqual({ kind: "unavailable", next: { date: "2026-12-01", time: "10:00" }, productIds: [] });
    expect(await reserved()).toEqual([]);
  });

  it("is offered the next time when a line does not fit", async () => {
    // The 06:00 run is past its Cutoff: Reservations may take 5 pieces of "scarce".
    const pickup = { date: "2026-12-01", time: "12:00" };
    await created(request({ lines: [{ productId: scarce, quantity: 4 }], pickup }));

    const result = await createReservation(db, request({ lines: [{ productId: scarce, quantity: 2 }], pickup }));
    expect(result).toEqual({ kind: "unavailable", next: { date: "2026-12-01", time: "14:30" }, productIds: [scarce] });
  });
});

describe("the race for the last pieces", () => {
  it("gives exactly one of several simultaneous Reservations the last piece", async () => {
    const pickup = { date: "2026-12-01", time: "12:00" };
    await created(request({ lines: [{ productId: scarce, quantity: 4 }], pickup }));
    expect(await available(scarce, pickup)).toBe(1);

    // Open every pooled connection first, so the competitors really run at the same time instead of
    // waiting one after another for a new connection.
    await Promise.all(Array.from({ length: 5 }, () => db.execute(sql`SELECT pg_sleep(0.05)`)));
    const results = await Promise.all(
      ["A", "B", "C", "D"].map((name) =>
        createReservation(db, request({ name, lines: [{ productId: scarce, quantity: 1 }], pickup })),
      ),
    );

    expect(results.filter((r) => r.kind === "created")).toHaveLength(1);
    const others = results.filter((r) => r.kind !== "created");
    expect(others).toHaveLength(3);
    for (const other of others) {
      expect(other).toEqual({ kind: "unavailable", next: { date: "2026-12-01", time: "14:30" }, productIds: [scarce] });
    }
    expect(await available(scarce, pickup)).toBe(0);
  });
});

describe("the clock of a Reservation that waits for the lock", () => {
  const nap = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  /** Starts `createReservation` at 17:59 while another transaction holds the run's lock, and moves the clock to 18:00 before it is let go. */
  async function createAcrossTheCutoff(quantity: number) {
    // Pickup tomorrow noon: the 06:00 run, whose Cutoff (12 h before) is 2026-12-01 18:00.
    setNow("2026-12-01T17:59:00+01:00");
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const hasLock = new Promise<void>((resolve) => (locked = resolve));
    const holder = db.transaction(async (tx) => {
      await lockBakeRuns(tx, [{ productId: scarce, date: PICKUP.date }]);
      locked();
      await held;
    });
    await hasLock;
    const pending = createReservation(db, request({ lines: [{ productId: scarce, quantity }] }));
    await nap(200);
    setNow("2026-12-01T18:00:00+01:00");
    release();
    await holder;
    return pending;
  }

  it("counts a Reservation that gets the lock after the Cutoff as made after it: the share limits it", async () => {
    // Counter Stock 11: before the Cutoff 6 pieces fit, after it only 5.
    expect(await createAcrossTheCutoff(6)).toMatchObject({ kind: "unavailable", productIds: [scarce] });
  });

  it("stores the instant after the lock as createdAt", async () => {
    const result = await createAcrossTheCutoff(5);
    if (result.kind !== "created") throw new Error(`Expected created, got ${JSON.stringify(result)}`);
    const [row] = await db.select().from(reservations);
    expect(row.createdAt).toEqual(new Date("2026-12-01T18:00:00+01:00"));
  });
});

describe("creating several Reservations at once", () => {
  const tomorrow = { date: "2026-12-02", time: "12:00" };
  const later = { date: "2026-12-03", time: "15:00" };

  it("locks only the (Product, day) pairs of its own parts", async () => {
    const nap = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // rohlik has the lower id, so the batch takes (rohlik, tomorrow) first and then waits for (at50Kc, later), held here.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const hasLock = new Promise<void>((resolve) => (locked = resolve));
    const holder = db.transaction(async (tx) => {
      await lockBakeRuns(tx, [{ productId: at50Kc, date: later.date }]);
      locked();
      await held;
    });
    await hasLock;
    const batch = createReservations(db, [
      request({ lines: [{ productId: rohlik, quantity: 2 }], pickup: tomorrow }),
      request({ lines: [{ productId: at50Kc, quantity: 1 }], pickup: later }),
    ]);
    await nap(200);
    // (rohlik, later) is in the cross product of the batch, but no part has it: it must not wait.
    const outcome = await Promise.race([
      createReservation(db, request({ lines: [{ productId: rohlik, quantity: 1 }], pickup: later })).then((r) => r.kind),
      nap(3000).then(() => "blocked"),
    ]);
    release();
    await holder;
    expect((await batch).kind).toBe("created");
    expect(outcome).toBe("created");
  });

  it("creates every input, each with its own code, pickup and items", async () => {
    const result = await createReservations(db, [
      request({ lines: [{ productId: rohlik, quantity: 2 }], pickup: tomorrow }),
      request({ lines: [{ productId: at50Kc, quantity: 1 }], pickup: later }),
    ]);
    if (result.kind !== "created") throw new Error(`Expected created, got ${JSON.stringify(result)}`);
    expect(result.created).toHaveLength(2);
    expect(result.created[0].pickupCode).not.toBe(result.created[1].pickupCode);

    const [first, second] = await Promise.all(result.created.map((c) => getReservation(db, c.accessToken)));
    expect(first).toMatchObject({ pickup: tomorrow, items: [{ productId: rohlik, quantity: 2 }] });
    expect(second).toMatchObject({ pickup: later, items: [{ productId: at50Kc, quantity: 1 }] });
  });

  it.each([
    { label: "over 2,500 Kč", second: () => request({ lines: [{ productId: at250Kc, quantity: 11 }] }), kind: "call_us" },
    {
      label: "unavailable",
      second: () => request({ pickup: { date: "2026-12-01", time: "09:00" } }),
      kind: "unavailable",
    },
  ])("creates nothing when the second input is $label", async ({ second, kind }) => {
    const result = await createReservations(db, [request(), second()]);
    expect(result).toMatchObject({ kind: "failed", index: 1, result: { kind } });
    expect(await reserved()).toEqual([]);
    expect(await db.select().from(reservations)).toEqual([]);
  });

  it("lets a later input see the pieces of an earlier one", async () => {
    // The 06:00 run is past its Cutoff: Reservations may take 5 pieces of "scarce".
    const pickup = { date: "2026-12-01", time: "12:00" };
    const result = await createReservations(db, [
      request({ lines: [{ productId: scarce, quantity: 5 }], pickup }),
      request({ lines: [{ productId: scarce, quantity: 1 }], pickup }),
    ]);
    expect(result).toEqual({
      kind: "failed",
      index: 1,
      result: { kind: "unavailable", next: { date: "2026-12-01", time: "14:30" }, productIds: [scarce] },
    });
    expect(await available(scarce, pickup)).toBe(5);
    expect(await db.select().from(reservations)).toEqual([]);
  });

  it("fails an invalid name at index 0", async () => {
    const result = await createReservations(db, [request({ name: "  " }), request()]);
    expect(result).toEqual({ kind: "failed", index: 0, result: { kind: "invalid", fields: ["name"] } });
    expect(await db.select().from(reservations)).toEqual([]);
  });
});

describe("Pickup Codes", () => {
  it("retries with a new code when the first one belongs to an open Reservation", async () => {
    await created(request(), { pickupCode: () => "R-1111" });
    const codes = ["R-1111", "R-1111", "R-2222"];
    const second = await created(request(), { pickupCode: () => codes.shift()! });
    expect(second.pickupCode).toBe("R-2222");
    expect(await reserved()).toHaveLength(2);
  });

  it("treats the code of a pending Reservation as taken too", async () => {
    await created(request({ lines: [{ productId: at1Kc, quantity: 11 }] }), { pickupCode: () => "R-1111" });
    const codes = ["R-1111", "R-3333"];
    expect((await created(request(), { pickupCode: () => codes.shift()! })).pickupCode).toBe("R-3333");
  });

  it.each([
    { label: "cancelled", status: "cancelled" },
    { label: "picked-up", status: "picked_up" },
  ] as const)("accepts the code of a $label Reservation as it is", async ({ status }) => {
    const [old] = await db
      .insert(reservations)
      .values({
        pickupCode: "R-4444",
        status,
        channel: "web",
        customerName: "Old",
        customerPhone: "+420700000000",
        pickupDate: "2026-12-02",
        pickupTime: "12:00",
        createdAt: new Date(NOW),
      })
      .returning({ id: reservations.id });
    await db.insert(reservationItems).values({
      reservationId: old.id,
      productId: rohlik,
      quantity: 1,
      unitPriceMinor: 450,
      bakeDate: "2026-12-02",
      ovenTime: "06:00",
    });

    expect((await created(request(), { pickupCode: () => "R-4444" })).pickupCode).toBe("R-4444");
  });

  it("accepts the code of a No-show of yesterday: a code is held only on its own pickup day", async () => {
    await db.insert(reservations).values({
      pickupCode: "R-5555",
      status: "confirmed",
      channel: "web",
      customerName: "Old",
      customerPhone: "+420700000000",
      pickupDate: "2026-11-30",
      pickupTime: "12:00",
      createdAt: new Date("2026-11-29T10:00:00+01:00"),
    });
    expect((await created(request(), { pickupCode: () => "R-5555" })).pickupCode).toBe("R-5555");
  });

  it("skips an injected code that is taken and asks again", async () => {
    await created(request(), { pickupCode: () => "R-1111" });
    let asked = 0;
    const result = await created(request(), {
      pickupCode: (taken) => {
        asked++;
        expect(taken.has("R-1111")).toBe(true);
        return asked < 3 ? "R-1111" : "R-2222";
      },
    });
    expect(result.pickupCode).toBe("R-2222");
    expect(asked).toBe(3);
  });

  /** Many Reservations in one statement, as if the codes R-1000.. were handed out. */
  async function holdCodes(from: number, to: number, pickupDate: string) {
    await db.execute(sql`
      INSERT INTO reservations (pickup_code, status, channel, customer_name, customer_phone, pickup_date, pickup_time, created_at)
      SELECT 'R-' || g, 'confirmed', 'web', 'Held', '+420700000000', ${pickupDate}::date, '12:00', now()
      FROM generate_series(${from}::int, ${to}::int) AS g`);
  }

  it("finds the one free code when 8,999 of 9,000 are held by open Reservations from today on", async () => {
    await holdCodes(1000, 9998, "2026-12-02");
    expect((await created(request())).pickupCode).toBe("R-9999");
  });

  it("still creates a Reservation when No-shows of past days hold all 9,000 codes", async () => {
    await holdCodes(1000, 9999, "2026-11-30");
    expect((await created(request())).pickupCode).toMatch(/^R-[1-9]\d{3}$/);
  });

  it("reuses a code of another day when every code is taken, but never one taken on the pickup day", async () => {
    await holdCodes(1000, 9998, "2026-12-03");
    await holdCodes(9999, 9999, "2026-12-02");
    // R-1000..R-9998 are held on 12-03 only: for 12-02 they are free; R-9999 is held on 12-02.
    const code = (await created(request())).pickupCode;
    expect(code).not.toBe("R-9999");
  });

  it("is refused by the database: two open Reservations of one day with one code", async () => {
    const row = {
      pickupCode: "R-7777",
      status: "confirmed" as const,
      channel: "web" as const,
      customerName: "A",
      customerPhone: "+420700000000",
      pickupDate: "2026-12-02",
      pickupTime: "12:00",
      createdAt: new Date(NOW),
    };
    await db.insert(reservations).values(row);
    await expect(db.insert(reservations).values({ ...row, status: "pending" })).rejects.toThrow();
    // Another day, or a closed Reservation, is fine.
    await db.insert(reservations).values({ ...row, pickupDate: "2026-12-03" });
    await db.insert(reservations).values({ ...row, status: "cancelled" });
  });

  it("makes codes of R- and 4 digits by default", async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 5; i++) codes.add((await created(request())).pickupCode);
    expect(codes.size).toBe(5);
    for (const code of codes) expect(code).toMatch(/^R-[1-9]\d{3}$/);
  });
});

describe("cancelling", () => {
  it("sets Zrušeno and returns the pieces to the run", async () => {
    const pickup = { date: "2026-12-01", time: "12:00" };
    const result = await created(request({ lines: [{ productId: scarce, quantity: 4 }], pickup }));
    expect(await available(scarce, pickup)).toBe(1);

    expect(await cancelReservation(db, card, result.accessToken)).toBe(true);

    expect((await getReservation(db, result.accessToken))?.status).toBe("cancelled");
    expect(await available(scarce, pickup)).toBe(5);
  });

  it("changes nothing the second time", async () => {
    const result = await created(request());
    await cancelReservation(db, card, result.accessToken);
    expect(await cancelReservation(db, card, result.accessToken)).toBe(false);
    expect((await getReservation(db, result.accessToken))?.status).toBe("cancelled");
  });

  it("cannot cancel a picked-up Reservation", async () => {
    const result = await created(request());
    await db.update(reservations).set({ status: "picked_up" });
    expect(await cancelReservation(db, card, result.accessToken)).toBe(false);
    expect((await getReservation(db, result.accessToken))?.status).toBe("picked_up");
  });

  it("cancels a pending Reservation too", async () => {
    const result = await created(request({ lines: [{ productId: at1Kc, quantity: 11 }] }));
    expect(result.status).toBe("pending");
    expect(await cancelReservation(db, card, result.accessToken)).toBe(true);
  });

  it("finds nothing for a token that is not one", async () => {
    expect(await cancelReservation(db, card, "x")).toBe(false);
  });
});

describe("No-shows", () => {
  const today = { date: "2026-12-01", time: "12:00" }; // closing time is 21:00 (no settings row: the default)

  it("can still be cancelled at 20:59 on the pickup day", async () => {
    const result = await created(request({ pickup: today }));
    setNow("2026-12-01T20:59:00+01:00");

    expect((await getReservation(db, result.accessToken))?.status).toBe("confirmed");
    expect(await cancelReservation(db, card, result.accessToken)).toBe(true);
    expect((await getReservation(db, result.accessToken))?.status).toBe("cancelled");
  });

  it.each([
    { label: "21:00 on the pickup day", at: "2026-12-01T21:00:00+01:00" },
    { label: "the next day", at: "2026-12-02T09:00:00+01:00" },
  ])("is a no_show from $label: it cannot be cancelled, so a Guest cannot erase it", async ({ at }) => {
    const result = await created(request({ pickup: today }));
    setNow(at);

    expect((await getReservation(db, result.accessToken))?.status).toBe("no_show");
    expect(await cancelReservation(db, card, result.accessToken)).toBe(false);
    expect((await getReservation(db, result.accessToken))?.status).toBe("no_show");
  });

  it("is also the fate of a pending Reservation", async () => {
    const result = await created(request({ lines: [{ productId: at1Kc, quantity: 11 }], pickup: today }));
    expect(result.status).toBe("pending");
    setNow("2026-12-02T09:00:00+01:00");
    expect((await getReservation(db, result.accessToken))?.status).toBe("no_show");
  });

  it("does not touch Reservations that were picked up or cancelled", async () => {
    const pickedUp = await created(request({ pickup: today }));
    await db.update(reservations).set({ status: "picked_up" });
    const cancelled = await created(request({ pickup: today }));
    await cancelReservation(db, card, cancelled.accessToken);
    setNow("2026-12-02T09:00:00+01:00");

    expect((await getReservation(db, pickedUp.accessToken))?.status).toBe("picked_up");
    expect((await getReservation(db, cancelled.accessToken))?.status).toBe("cancelled");
  });

  it("follows the closing time in the settings", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "08:00", closesAt: "18:30" });
    const result = await created(request({ pickup: today }));
    setNow("2026-12-01T18:29:00+01:00");
    expect((await getReservation(db, result.accessToken))?.status).toBe("confirmed");
    setNow("2026-12-01T18:30:00+01:00");
    expect((await getReservation(db, result.accessToken))?.status).toBe("no_show");
  });
});
