import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, reservationItems, reservations, settings } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { listDay } from "./desk";
import type { Channel, ReservationStatus } from "./service";

const db = getDb();
const DAY = "2026-12-01"; // Tuesday
const NEXT_DAY = "2026-12-02";

let rohlik: number; // 4,50 Kč
let kolac: number; // 25 Kč

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const values = { categoryId: category.id, description: { cs: "" } };
  [{ id: rohlik }, { id: kolac }] = await db
    .insert(products)
    .values([
      { ...values, slug: "rohlik", name: { cs: "Rohlík", en: "Roll" }, priceMinor: 450 },
      { ...values, slug: "kolac", name: { cs: "Koláč" }, priceMinor: 2500 },
    ])
    .returning({ id: products.id });
});

beforeEach(async () => {
  await db.delete(reservations);
  await db.delete(settings);
  setNow(`${DAY}T10:00:00+01:00`);
});

afterEach(() => resetClock());

let counter = 0;

/** Inserts a Reservation row of our own (the service is not what is tested here). */
async function insert(
  overrides: Partial<{
    status: ReservationStatus;
    channel: Channel;
    name: string;
    phone: string;
    note: string | null;
    pickupDate: string;
    pickupTime: string;
    items: [productId: number, quantity: number, unitPriceMinor: number][];
  }> = {},
): Promise<number> {
  const { items = [[rohlik, 2, 450]], name, phone, ...row } = overrides;
  counter += 1;
  const [created] = await db
    .insert(reservations)
    .values({
      pickupCode: `R-${1000 + counter}`,
      status: "confirmed",
      channel: "web",
      customerName: name ?? `Zákazník ${counter}`,
      customerPhone: phone ?? "+420777123456",
      pickupDate: DAY,
      pickupTime: "12:00",
      createdAt: new Date(`${DAY}T08:00:00+01:00`),
      ...row,
    })
    .returning({ id: reservations.id });
  await db.insert(reservationItems).values(
    items.map(([productId, quantity, unitPriceMinor]) => ({
      reservationId: created.id,
      productId,
      quantity,
      unitPriceMinor,
      bakeDate: row.pickupDate ?? DAY,
      ovenTime: "06:00",
    })),
  );
  return created.id;
}

const ids = (list: { id: number }[]) => list.map((r) => r.id);

describe("the day's list", () => {
  it("shows every field Staff need to confirm, call and hand out", async () => {
    const id = await insert({
      status: "pending",
      channel: "telegram",
      name: "Karolína Němcová",
      phone: "+420700000118",
      note: "Bez sezamu",
      pickupTime: "18:30",
      items: [
        [rohlik, 24, 450],
        [kolac, 2, 2500],
      ],
    });

    const [row] = await listDay(db, DAY);

    expect(row).toEqual({
      id,
      pickupCode: expect.stringMatching(/^R-\d{4}$/),
      status: "pending",
      channel: "telegram",
      name: "Karolína Němcová",
      phone: "+420700000118",
      note: "Bez sezamu",
      pickupTime: "18:30",
      items: [
        { productId: rohlik, name: "Rohlík", quantity: 24, unitPriceMinor: 450 },
        { productId: kolac, name: "Koláč", quantity: 2, unitPriceMinor: 2500 },
      ],
      totalMinor: 24 * 450 + 2 * 2500,
    });
  });

  it("names the Products in the asked language", async () => {
    await insert();
    const [row] = await listDay(db, DAY, "en");
    expect(row.items[0].name).toBe("Roll");
  });

  it("lists only the chosen day and nothing on a day without Reservations", async () => {
    const today = await insert({ pickupDate: DAY });
    const tomorrow = await insert({ pickupDate: NEXT_DAY });
    expect(ids(await listDay(db, DAY))).toEqual([today]);
    expect(ids(await listDay(db, NEXT_DAY))).toEqual([tomorrow]);
    expect(await listDay(db, "2026-12-10")).toEqual([]);
  });

  it("puts the Reservations waiting for confirmation first, then everything else, each group by pickup time", async () => {
    const confirmedEarly = await insert({ status: "confirmed", pickupTime: "09:00" });
    const pendingLate = await insert({ status: "pending", pickupTime: "17:00" });
    const cancelled = await insert({ status: "cancelled", pickupTime: "10:30" });
    const pendingEarly = await insert({ status: "pending", pickupTime: "11:00" });
    const pickedUp = await insert({ status: "picked_up", pickupTime: "09:30" });

    const list = await listDay(db, DAY);

    expect(ids(list)).toEqual([pendingEarly, pendingLate, confirmedEarly, pickedUp, cancelled]);
    expect(list.map((r) => r.status)).toEqual(["pending", "pending", "confirmed", "picked_up", "cancelled"]);
  });

  it("breaks a tie of pickup times by id", async () => {
    const first = await insert({ pickupTime: "12:00" });
    const second = await insert({ pickupTime: "12:00" });
    expect(ids(await listDay(db, DAY))).toEqual([first, second]);
  });
});

describe("No-shows", () => {
  const at = (time: string, date = DAY) => setNow(`${date}T${time}:00+01:00`);

  it("shows a confirmed Reservation as confirmed at 20:59 on its pickup day", async () => {
    await insert({ status: "confirmed" });
    at("20:59");
    expect((await listDay(db, DAY))[0].status).toBe("confirmed");
  });

  it("shows it as a No-show from 21:00 and on later days", async () => {
    await insert({ status: "confirmed" });
    at("21:00");
    expect((await listDay(db, DAY))[0].status).toBe("no_show");
    at("08:00", NEXT_DAY);
    expect((await listDay(db, DAY))[0].status).toBe("no_show");
  });

  it("does the same for a Reservation that was never confirmed, and puts it with the rest, not first", async () => {
    const pending = await insert({ status: "pending", pickupTime: "17:00" });
    const confirmed = await insert({ status: "confirmed", pickupTime: "09:00" });
    at("21:00");
    const list = await listDay(db, DAY);
    expect(ids(list)).toEqual([confirmed, pending]);
    expect(list.map((r) => r.status)).toEqual(["no_show", "no_show"]);
  });

  it("never shows a picked-up or cancelled Reservation as a No-show", async () => {
    await insert({ status: "picked_up", pickupTime: "09:00" });
    await insert({ status: "cancelled", pickupTime: "10:00" });
    at("23:00", NEXT_DAY);
    expect((await listDay(db, DAY)).map((r) => r.status)).toEqual(["picked_up", "cancelled"]);
  });

  it("uses the closing time of the settings", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "09:00", closesAt: "18:00", afterCutoffSharePercent: 50 });
    await insert({ status: "confirmed" });
    at("17:59");
    expect((await listDay(db, DAY))[0].status).toBe("confirmed");
    at("18:00");
    expect((await listDay(db, DAY))[0].status).toBe("no_show");
  });
});
