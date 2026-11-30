import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "./client";
import { loadAvailabilityInput } from "./availability";
import { bakeRunOverrides, categories, products, reservationItems, reservations, settings, standardSchedule } from "./schema";

const db = getDb();
const NOW = new Date("2026-12-01T10:00:00+01:00");

let codeCounter = 1000;
let rohlik: number;
let houska: number;

async function addReservation(
  status: "pending" | "confirmed" | "picked_up" | "cancelled",
  createdAt: string,
  items: { productId: number; quantity: number; bakeDate: string; ovenTime: string }[],
) {
  const [row] = await db
    .insert(reservations)
    .values({
      pickupCode: `R-${codeCounter++}`,
      status,
      channel: "web",
      customerName: "Test",
      customerPhone: "+420700000000",
      pickupDate: items[0].bakeDate,
      pickupTime: "15:30",
      createdAt: new Date(createdAt),
    })
    .returning({ id: reservations.id });
  await db.insert(reservationItems).values(items.map((i) => ({ ...i, reservationId: row.id, unitPriceMinor: 450 })));
}

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const values = { categoryId: category.id, description: { cs: "" }, priceMinor: 450 };
  [{ id: rohlik }, { id: houska }] = await db
    .insert(products)
    .values([
      { ...values, slug: "rohlik", name: { cs: "Rohlík" } },
      { ...values, slug: "houska", name: { cs: "Houska" } },
    ])
    .returning({ id: products.id });
  await db.insert(standardSchedule).values([
    { productId: rohlik, weekdays: [1, 2, 3, 4, 5], ovenTime: "06:00", cutoffHours: 12, counterStock: 120 },
    { productId: rohlik, weekdays: [6, 7], ovenTime: "14:30", cutoffHours: 2, counterStock: 60 },
    { productId: houska, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 100 },
  ]);
});

beforeEach(async () => {
  await db.delete(reservations);
  await db.delete(settings);
  await db.delete(bakeRunOverrides);
});

describe("loadAvailabilityInput", () => {
  it("reads the whole Standard Schedule", async () => {
    const input = await loadAvailabilityInput(db, NOW);
    expect(input.schedule).toHaveLength(3);
    expect(input.schedule).toContainEqual({
      productId: rohlik,
      weekdays: [6, 7],
      ovenTime: "14:30",
      cutoffHours: 2,
      counterStock: 60,
    });
  });

  it("reads the schedule in id order, whatever the physical order of the rows", async () => {
    const before = (await loadAvailabilityInput(db, NOW)).schedule.map((e) => e.counterStock);
    // Updating a row moves it in the table's storage, so a read without ORDER BY would put it last.
    await db.update(standardSchedule).set({ counterStock: 121 }).where(eq(standardSchedule.counterStock, 120));
    const after = (await loadAvailabilityInput(db, NOW)).schedule.map((e) => e.counterStock);
    expect(after).toEqual(before.map((n) => (n === 120 ? 121 : n)));
    await db.update(standardSchedule).set({ counterStock: 120 }).where(eq(standardSchedule.counterStock, 121));
  });

  it("reads the opening hours and the after-Cutoff share from the settings, and takes now from its argument", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "08:00", closesAt: "18:30", afterCutoffSharePercent: 30 });
    const input = await loadAvailabilityInput(db, NOW);
    expect(input).toMatchObject({ opensAt: "08:00", closesAt: "18:30", afterCutoffSharePercent: 30, now: NOW });
  });

  it("falls back to the default settings when there is no settings row", async () => {
    const input = await loadAvailabilityInput(db, NOW);
    expect(input).toMatchObject({ opensAt: "09:00", closesAt: "21:00", afterCutoffSharePercent: 50 });
  });

  it("the share defaults to 50 in the database too", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "21:00" });
    expect((await loadAvailabilityInput(db, NOW)).afterCutoffSharePercent).toBe(50);
  });

  it("rejects a share outside 0..100", async () => {
    await expect(db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "21:00", afterCutoffSharePercent: 101 })).rejects.toThrow();
    await expect(db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "21:00", afterCutoffSharePercent: -1 })).rejects.toThrow();
  });

  it("reads the items of open Reservations, with the time the Reservation was made", async () => {
    await addReservation("confirmed", "2026-11-30T09:15:00+01:00", [
      { productId: rohlik, quantity: 3, bakeDate: "2026-12-02", ovenTime: "06:00" },
      { productId: houska, quantity: 2, bakeDate: "2026-12-02", ovenTime: "06:00" },
    ]);
    const { reserved } = await loadAvailabilityInput(db, NOW);
    expect(reserved).toHaveLength(2);
    expect(reserved).toContainEqual({
      productId: rohlik,
      bakeDate: "2026-12-02",
      ovenTime: "06:00",
      quantity: 3,
      reservedAt: new Date("2026-11-30T09:15:00+01:00"),
    });
  });

  it("counts pending, confirmed and picked-up Reservations, but not cancelled ones", async () => {
    const item = (quantity: number) => [{ productId: rohlik, quantity, bakeDate: "2026-12-03", ovenTime: "06:00" }];
    await addReservation("pending", "2026-11-30T09:00:00+01:00", item(1));
    await addReservation("confirmed", "2026-11-30T09:00:00+01:00", item(2));
    await addReservation("picked_up", "2026-11-30T09:00:00+01:00", item(4));
    await addReservation("cancelled", "2026-11-30T09:00:00+01:00", item(8));
    const { reserved } = await loadAvailabilityInput(db, NOW);
    expect(reserved.map((r) => r.quantity).sort()).toEqual([1, 2, 4]);
  });

  it("leaves out items of days before today in Prague, and keeps today's", async () => {
    const item = (bakeDate: string, quantity: number) => ({ productId: rohlik, quantity, bakeDate, ovenTime: "06:00" });
    await addReservation("confirmed", "2026-11-29T09:00:00+01:00", [item("2026-11-30", 1)]);
    await addReservation("confirmed", "2026-11-29T09:00:00+01:00", [item("2026-12-01", 2)]);
    const { reserved } = await loadAvailabilityInput(db, NOW);
    expect(reserved.map((r) => r.quantity)).toEqual([2]);
  });

  it("goes by the Prague date of `at`, not the UTC date", async () => {
    // 23:30 UTC on 11-30 is 00:30 on 12-01 in Prague: 11-30 is already past.
    const item = (bakeDate: string, quantity: number) => ({ productId: rohlik, quantity, bakeDate, ovenTime: "06:00" });
    await addReservation("confirmed", "2026-11-29T09:00:00+01:00", [item("2026-11-30", 1)]);
    await addReservation("confirmed", "2026-11-29T09:00:00+01:00", [item("2026-12-01", 2)]);
    const { reserved } = await loadAvailabilityInput(db, new Date("2026-11-30T23:30:00Z"));
    expect(reserved.map((r) => r.quantity)).toEqual([2]);
  });

  it("reads the days' own numbers from today on, and leaves out yesterday's", async () => {
    const own = { productId: rohlik, ovenTime: "14:30", counterStock: 40 };
    await db.insert(bakeRunOverrides).values([
      { ...own, bakeDate: "2026-11-30", cutoffHours: null },
      { ...own, bakeDate: "2026-12-01", cutoffHours: null },
      { ...own, bakeDate: "2026-12-05", counterStock: 25, cutoffHours: 1 },
    ]);

    const { overrides } = await loadAvailabilityInput(db, NOW);

    expect(overrides).toHaveLength(2);
    expect(overrides).toContainEqual({ productId: rohlik, bakeDate: "2026-12-01", ovenTime: "14:30", counterStock: 40, cutoffHours: null });
    expect(overrides).toContainEqual({ productId: rohlik, bakeDate: "2026-12-05", ovenTime: "14:30", counterStock: 25, cutoffHours: 1 });
  });

  it("can run inside a transaction", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "21:00", afterCutoffSharePercent: 10 });
    const input = await db.transaction((tx) => loadAvailabilityInput(tx, NOW));
    expect(input.afterCutoffSharePercent).toBe(10);
    expect(input.schedule).toHaveLength(3);
  });
});
