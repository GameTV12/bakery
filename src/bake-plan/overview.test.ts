import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { products, reservations } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { type Catalog, insertCatalog, insertReservation, type NewRow } from "../../tests/support/reservation-rows";
import { overview } from "./overview";

const db = getDb();
const TODAY = "2026-12-01"; // Tuesday

let catalog: Catalog;
let rohlik: number; // 4,50 Kč
let kolac: number; // 25 Kč, made to order in these tests

beforeAll(async () => {
  catalog = await insertCatalog(db);
  ({ rohlik, kolac } = catalog);
  await db.update(products).set({ madeToOrder: true }).where(eq(products.id, kolac));
});

beforeEach(async () => {
  await db.delete(reservations);
  setNow(`${TODAY}T10:00:00+01:00`);
});

afterEach(() => resetClock());

const insert = (row: NewRow = {}) => insertReservation(db, catalog, row);

describe("the window and the sums", () => {
  it("sums the reserved pieces per day and Product over today and the 13 days after it", async () => {
    await insert({ pickupDate: "2026-12-01", items: [[rohlik, 3, 450]] });
    await insert({ pickupDate: "2026-12-01", items: [[rohlik, 5, 450], [kolac, 1, 2500]] });
    await insert({ pickupDate: "2026-12-14", items: [[rohlik, 2, 450]] }); // today + 13: the last day
    await insert({ pickupDate: "2026-12-15", items: [[rohlik, 9, 450]] }); // today + 14: out
    await insert({ pickupDate: "2026-11-30", items: [[rohlik, 9, 450]] }); // yesterday: out
    await insert({ pickupDate: "2026-12-02", items: [[rohlik, 9, 450]], status: "cancelled" }); // cancelled: out

    const { days } = await overview(db, { onlyNew: false });

    expect(days.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-14"]);
    expect(days[0].products).toEqual([
      { productId: rohlik, name: "Rohlík", madeToOrder: false, pieces: 8 },
      { productId: kolac, name: "Koláč", madeToOrder: true, pieces: 1 },
    ]);
    expect(days[1].products).toEqual([{ productId: rohlik, name: "Rohlík", madeToOrder: false, pieces: 2 }]);
  });

  it("counts pending and picked-up Reservations too", async () => {
    await insert({ status: "pending", items: [[rohlik, 1, 450]] });
    await insert({ status: "picked_up", items: [[rohlik, 2, 450]] });
    const { days } = await overview(db, { onlyNew: false });
    expect(days[0].products[0].pieces).toBe(3);
    expect(days[0].reservations.map((r) => r.status).sort()).toEqual(["pending", "picked_up"]);
  });

  it("names the Products in the asked language", async () => {
    await insert();
    const { days } = await overview(db, { onlyNew: false, locale: "en" });
    expect(days[0].products[0].name).toBe("Roll");
  });

  it("has no day without Reservations", async () => {
    expect(await overview(db, { onlyNew: false })).toMatchObject({ days: [] });
  });
});

describe("each Reservation of a day", () => {
  it("shows when it came in, who, when to pick up and what, newest first", async () => {
    const older = await insert({
      name: "Jana Nováková",
      pickupTime: "09:30",
      createdAt: new Date("2026-11-28T08:00:00+01:00"),
      items: [[rohlik, 6, 450]],
    });
    const newer = await insert({
      name: "Petr Dvořák",
      status: "pending",
      pickupTime: "15:00",
      createdAt: new Date("2026-11-30T09:15:00+01:00"),
      items: [[rohlik, 2, 450], [kolac, 1, 2500]],
    });

    const [day] = (await overview(db, { onlyNew: false })).days;

    expect(day.reservations.map((r) => r.id)).toEqual([newer, older]);
    expect(day.reservations[0]).toEqual({
      id: newer,
      pickupCode: expect.stringMatching(/^R-\d{4}$/),
      name: "Petr Dvořák",
      pickupTime: "15:00",
      createdAt: new Date("2026-11-30T09:15:00+01:00"),
      status: "pending",
      items: [
        { name: "Rohlík", quantity: 2, madeToOrder: false },
        { name: "Koláč", quantity: 1, madeToOrder: true },
      ],
      madeToOrder: true,
      big: false,
    });
    expect(day.reservations[1]).toMatchObject({ createdAt: new Date("2026-11-28T08:00:00+01:00"), madeToOrder: false });
  });

  it("derives a No-show on a day that has closed", async () => {
    await insert({ status: "confirmed" });
    setNow(`${TODAY}T21:00:00+01:00`);
    const [day] = (await overview(db, { onlyNew: false })).days;
    expect(day.reservations[0].status).toBe("no_show");
  });
});

describe("big Reservations", () => {
  const bigOf = async (items: [number, number, number][]) => {
    await db.delete(reservations);
    await insert({ items });
    return (await overview(db, { onlyNew: false })).days[0].reservations[0].big;
  };

  it("are those the Guest limits would not confirm at once (the thresholds themselves are tested in the Reservation service)", async () => {
    expect(await bigOf([[rohlik, 10, 450]])).toBe(false);
    expect(await bigOf([[rohlik, 11, 450]])).toBe(true);
  });

  it("use the price stored with the Reservation, not today's price", async () => {
    await db.update(products).set({ priceMinor: 99_999 }).where(eq(products.id, rohlik));
    expect(await bigOf([[rohlik, 2, 450]])).toBe(false);
    await db.update(products).set({ priceMinor: 450 }).where(eq(products.id, rohlik));
  });
});

describe("the filter 'new since yesterday'", () => {
  it("keeps what was created at or after yesterday 00:00 Prague time, and the sums follow", async () => {
    const boundary = new Date("2026-11-30T00:00:00+01:00");
    const exactly = await insert({ createdAt: boundary, items: [[rohlik, 3, 450]] });
    await insert({ createdAt: new Date(boundary.getTime() - 60_000), items: [[rohlik, 4, 450]] }); // a minute earlier
    const recent = await insert({ createdAt: new Date("2026-12-01T09:00:00+01:00"), items: [[rohlik, 5, 450]] });

    const all = await overview(db, { onlyNew: false });
    const onlyNew = await overview(db, { onlyNew: true });

    expect(all.days[0].products[0].pieces).toBe(12);
    expect(all.days[0].reservations).toHaveLength(3);
    expect(onlyNew.days[0].reservations.map((r) => r.id)).toEqual([recent, exactly]);
    expect(onlyNew.days[0].products[0].pieces).toBe(8);
  });

  it("returns the boundary, for the label", async () => {
    expect((await overview(db, { onlyNew: true })).since).toEqual(new Date("2026-11-30T00:00:00+01:00"));
    expect((await overview(db, { onlyNew: false })).since).toBeNull();
  });

  it("drops a day that has nothing new", async () => {
    await insert({ pickupDate: "2026-12-03", createdAt: new Date("2026-11-20T09:00:00+01:00") });
    expect((await overview(db, { onlyNew: true })).days).toEqual([]);
  });
});
