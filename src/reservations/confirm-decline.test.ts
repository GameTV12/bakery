import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadAvailabilityInput } from "@/db/availability";
import { getDb } from "@/db/client";
import { categories, products, reservations, settings, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { listDay } from "./desk";
import { confirmReservation, createReservation, declineReservation, type ReservationStatus } from "./service";

// Staff changing the status of a Reservation: confirm and decline. Rows are made through the
// service (a 600 Kč order is pending) or inserted, and read back through the desk list.

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";
const PICKUP = { date: "2026-12-02", time: "12:00" };

let kolac: number; // 100 Kč, Counter Stock 20

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const [product] = await db
    .insert(products)
    .values({ slug: "kolac", categoryId: category.id, name: { cs: "Koláč" }, description: { cs: "" }, priceMinor: 10_000 })
    .returning({ id: products.id });
  kolac = product.id;
  await db.insert(standardSchedule).values({
    productId: kolac,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    ovenTime: "06:00",
    cutoffHours: 12,
    counterStock: 20,
  });
});

beforeEach(async () => {
  setNow(NOW);
  await db.delete(reservations);
  await db.delete(settings);
});

afterEach(() => resetClock());

/** A Reservation of 6 koláčů (600 Kč): above the Guest limit, so it waits for Staff. */
async function pendingReservation(pickup = PICKUP): Promise<number> {
  const result = await createReservation(db, {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId: kolac, quantity: 6 }],
    pickup,
  });
  if (result.kind !== "created" || result.status !== "pending") throw new Error(`Expected pending, got ${JSON.stringify(result)}`);
  return result.id;
}

async function statusOf(id: number, date = PICKUP.date) {
  return (await listDay(db, date)).find((r) => r.id === id)?.status;
}

async function setStatus(id: number, status: ReservationStatus) {
  await db.update(reservations).set({ status }).where(eq(reservations.id, id));
}

describe("confirming", () => {
  it("turns a pending Reservation into a confirmed one and says which day to show", async () => {
    const id = await pendingReservation();
    expect(await confirmReservation(db, id)).toEqual({ kind: "changed", pickupDate: PICKUP.date });
    expect(await statusOf(id)).toBe("confirmed");
  });

  it("changes nothing the second time", async () => {
    const id = await pendingReservation();
    await confirmReservation(db, id);
    expect(await confirmReservation(db, id)).toEqual({ kind: "unchanged", pickupDate: PICKUP.date });
    expect(await statusOf(id)).toBe("confirmed");
  });

  it.each(["confirmed", "picked_up", "cancelled"] as const)("refuses a %s Reservation", async (status) => {
    const id = await pendingReservation();
    await setStatus(id, status);
    expect((await confirmReservation(db, id)).kind).toBe("unchanged");
    expect(await statusOf(id)).toBe(status);
  });

  it("refuses a pending Reservation once its pickup day has closed (a No-show)", async () => {
    const id = await pendingReservation();
    setNow("2026-12-02T21:00:00+01:00");
    expect((await confirmReservation(db, id)).kind).toBe("unchanged");
    expect(await statusOf(id)).toBe("no_show");
  });

  it("still confirms at 20:59 on the pickup day", async () => {
    const id = await pendingReservation();
    setNow("2026-12-02T20:59:00+01:00");
    expect((await confirmReservation(db, id)).kind).toBe("changed");
  });

  it("says when there is no such Reservation", async () => {
    expect(await confirmReservation(db, 999_999)).toEqual({ kind: "not_found" });
  });
});

describe("declining", () => {
  it("cancels a pending Reservation and returns its pieces to the Counter Stock", async () => {
    const id = await pendingReservation();
    const reservedItems = async () => (await loadAvailabilityInput(db, new Date(NOW))).reserved.length;
    expect(await reservedItems()).toBe(1);

    expect(await declineReservation(db, id)).toEqual({ kind: "changed", pickupDate: PICKUP.date });

    expect(await statusOf(id)).toBe("cancelled");
    expect(await reservedItems()).toBe(0);
  });

  it("changes nothing the second time", async () => {
    const id = await pendingReservation();
    await declineReservation(db, id);
    expect((await declineReservation(db, id)).kind).toBe("unchanged");
    expect(await statusOf(id)).toBe("cancelled");
  });

  it.each(["confirmed", "picked_up", "cancelled"] as const)("refuses a %s Reservation", async (status) => {
    const id = await pendingReservation();
    await setStatus(id, status);
    expect((await declineReservation(db, id)).kind).toBe("unchanged");
    expect(await statusOf(id)).toBe(status);
  });

  it("refuses a pending Reservation once its pickup day has closed (a No-show stays a No-show)", async () => {
    const id = await pendingReservation();
    setNow("2026-12-03T08:00:00+01:00");
    expect((await declineReservation(db, id)).kind).toBe("unchanged");
    expect(await statusOf(id)).toBe("no_show");
  });

  it("says when there is no such Reservation", async () => {
    expect(await declineReservation(db, 999_999)).toEqual({ kind: "not_found" });
  });
});
