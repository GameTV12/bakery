import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { overview } from "@/bake-plan/overview";
import { loadAvailabilityInput } from "@/db/availability";
import { getDb } from "@/db/client";
import { categories, products, reservations, settings, standardSchedule } from "@/db/schema";
import { runFor } from "@/lib/availability";
import { resetClock, setNow } from "@/lib/clock";
import { createReservation } from "@/reservations/service";
import { type Catalog, insertCatalog, insertReservation } from "../../tests/support/reservation-rows";
import { type LimitsInput, loadSettings, saveLimits } from "./service";

const db = getDb();
const TUESDAY = 2;
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
/** Tomorrow noon: the 06:00 run's Cutoff (12 h before) is still ahead, so nothing limits the quantity. */
const PICKUP = { date: "2026-12-02", time: "12:00" };

let catalog: Catalog;
let dear: number; // 100 Kč

/** The defaults, as the form would send them. */
const DEFAULT_INPUT: LimitsInput = {
  newCustomerTotalMinor: 50_000,
  newCustomerPiecesPerProduct: 10,
  regularTotalMinor: 100_000,
  noShowLimit: 2,
  noShowDays: 90,
  prepaidTotalMinor: 250_000,
  afterCutoffSharePercent: 50,
};

beforeAll(async () => {
  catalog = await insertCatalog(db);
  const [category] = await db.select().from(categories);
  [{ id: dear }] = await db
    .insert(products)
    .values({ slug: "dort", categoryId: category.id, name: { cs: "Dort" }, description: { cs: "" }, priceMinor: 10_000 })
    .returning({ id: products.id });
});

beforeEach(async () => {
  setNow("2026-12-01T10:00:00+01:00"); // Tuesday
  await db.delete(reservations);
  await db.delete(standardSchedule);
  await db.delete(settings);
  await db.insert(standardSchedule).values(
    [catalog.rohlik, catalog.kolac, dear].map((productId) => ({
      productId,
      weekdays: EVERY_DAY,
      ovenTime: "06:00",
      cutoffHours: 12,
      counterStock: 1000,
    })),
  );
});

afterEach(() => resetClock());

const reserve = (productId: number, quantity: number) =>
  createReservation(db, {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId, quantity }],
    pickup: PICKUP,
  });

describe("loadSettings", () => {
  it("gives the defaults when there is no settings row", async () => {
    expect(await loadSettings(db)).toEqual({
      opensAt: "09:00",
      closesAt: "21:00",
      afterCutoffSharePercent: 50,
      newCustomerTotalMinor: 50_000, // 500 Kč
      newCustomerPiecesPerProduct: 10,
      regularTotalMinor: 100_000, // 1,000 Kč
      noShowLimit: 2,
      noShowDays: 90,
      prepaidTotalMinor: 250_000, // 2,500 Kč
    });
  });
});

describe("saveLimits", () => {
  it("saves the limits and the share, and the next read has them", async () => {
    const result = await saveLimits(db, {
      newCustomerTotalMinor: 30_000,
      newCustomerPiecesPerProduct: 5,
      regularTotalMinor: 80_000,
      noShowLimit: 3,
      noShowDays: 30,
      prepaidTotalMinor: 200_000,
      afterCutoffSharePercent: 25,
    });

    expect(result).toEqual({ kind: "saved" });
    expect(await loadSettings(db)).toEqual({
      opensAt: "09:00",
      closesAt: "21:00",
      afterCutoffSharePercent: 25,
      newCustomerTotalMinor: 30_000,
      newCustomerPiecesPerProduct: 5,
      regularTotalMinor: 80_000,
      noShowLimit: 3,
      noShowDays: 30,
      prepaidTotalMinor: 200_000,
    });
  });

  it("keeps the opening hours of an existing row", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "08:00", closesAt: "18:30" });

    await saveLimits(db, { ...DEFAULT_INPUT, noShowLimit: 4 });

    expect(await loadSettings(db)).toMatchObject({ opensAt: "08:00", closesAt: "18:30", noShowLimit: 4 });
  });

  it("saves twice: the second save replaces the first", async () => {
    await saveLimits(db, { ...DEFAULT_INPUT, noShowDays: 30 });
    await saveLimits(db, { ...DEFAULT_INPUT, noShowDays: 60 });
    expect((await loadSettings(db)).noShowDays).toBe(60);
  });

  it("applies to the very next availability result: after the Cutoff, 50 % of 60 is 30, 25 % is 15", async () => {
    await db.delete(standardSchedule);
    await db.insert(standardSchedule).values({
      productId: catalog.rohlik,
      weekdays: [TUESDAY],
      ovenTime: "14:30",
      cutoffHours: 2,
      counterStock: 60,
    });
    const at = new Date("2026-12-01T13:00:00+01:00"); // the Cutoff was at 12:30
    const pickup = { date: "2026-12-01", time: "15:00" };
    const availableNow = async () => runFor(await loadAvailabilityInput(db, at), catalog.rohlik, pickup)?.available;

    expect(await availableNow()).toBe(30);
    await saveLimits(db, { ...DEFAULT_INPUT, afterCutoffSharePercent: 25 });

    expect(await availableNow()).toBe(15);
  });

  it("applies to the very next Reservation: a total of 600 Kč is pending, then confirmed when the limit is 600 Kč", async () => {
    expect(await reserve(dear, 6)).toMatchObject({ kind: "created", status: "pending" });

    await saveLimits(db, { ...DEFAULT_INPUT, newCustomerTotalMinor: 60_000 });

    expect(await reserve(dear, 6)).toMatchObject({ kind: "created", status: "confirmed" });
  });

  it("applies to the very next Reservation: 11 pieces of one Product are pending, then confirmed when 11 are allowed", async () => {
    expect(await reserve(catalog.rohlik, 11)).toMatchObject({ kind: "created", status: "pending" });

    await saveLimits(db, { ...DEFAULT_INPUT, newCustomerPiecesPerProduct: 11 });

    expect(await reserve(catalog.rohlik, 11)).toMatchObject({ kind: "created", status: "confirmed" });
  });

  it("applies to the very next Reservation: 3,000 Kč is 'call us', then pending when paying in advance may go to 3,000 Kč", async () => {
    expect(await reserve(dear, 30)).toEqual({ kind: "call_us" });

    await saveLimits(db, { ...DEFAULT_INPUT, prepaidTotalMinor: 300_000 });

    expect(await reserve(dear, 30)).toMatchObject({ kind: "created", status: "pending" });
  });

  it("applies to the Reservations the overview flags as big", async () => {
    await insertReservation(db, catalog, { pickupDate: "2026-12-02", items: [[dear, 6, 10_000]] });
    const big = async () => (await overview(db, { onlyNew: false })).days[0].reservations[0].big;

    expect(await big()).toBe(true);
    await saveLimits(db, { ...DEFAULT_INPUT, newCustomerTotalMinor: 60_000 });

    expect(await big()).toBe(false);
  });

  describe("validation", () => {
    it.each([
      ["newCustomerTotalMinor", null],
      ["newCustomerTotalMinor", -1],
      ["newCustomerTotalMinor", 10_000_001],
      ["newCustomerTotalMinor", 100.5],
      ["newCustomerPiecesPerProduct", null],
      ["newCustomerPiecesPerProduct", 0],
      ["newCustomerPiecesPerProduct", 101],
      ["regularTotalMinor", null],
      ["regularTotalMinor", -1],
      ["regularTotalMinor", 10_000_001],
      ["noShowLimit", null],
      ["noShowLimit", 0],
      ["noShowLimit", 101],
      ["noShowDays", null],
      ["noShowDays", 0],
      ["noShowDays", 366],
      ["prepaidTotalMinor", null],
      ["prepaidTotalMinor", -1],
      ["prepaidTotalMinor", 10_000_001],
      ["afterCutoffSharePercent", null],
      ["afterCutoffSharePercent", -1],
      ["afterCutoffSharePercent", 101],
    ] as const)("refuses %s = %s and saves nothing", async (field, value) => {
      const result = await saveLimits(db, { ...DEFAULT_INPUT, [field]: value });

      expect(result).toEqual({ kind: "invalid", errors: [field] });
      expect(await db.select().from(settings)).toEqual([]);
    });

    it.each([
      [
        "every minimum",
        { newCustomerTotalMinor: 0, newCustomerPiecesPerProduct: 1, regularTotalMinor: 0, noShowLimit: 1, noShowDays: 1, prepaidTotalMinor: 0, afterCutoffSharePercent: 0 },
      ],
      [
        "every maximum",
        { newCustomerTotalMinor: 10_000_000, newCustomerPiecesPerProduct: 100, regularTotalMinor: 10_000_000, noShowLimit: 100, noShowDays: 365, prepaidTotalMinor: 10_000_000, afterCutoffSharePercent: 100 },
      ],
    ])("accepts %s", async (_name, input) => {
      expect(await saveLimits(db, input)).toEqual({ kind: "saved" });
      expect(await loadSettings(db)).toMatchObject(input);
    });

    it("reports every wrong field together, in the order of the form", async () => {
      const result = await saveLimits(db, {
        ...DEFAULT_INPUT,
        noShowDays: 0,
        newCustomerPiecesPerProduct: null,
        afterCutoffSharePercent: 101,
      });
      expect(result).toEqual({
        kind: "invalid",
        errors: ["newCustomerPiecesPerProduct", "noShowDays", "afterCutoffSharePercent"],
      });
    });

    it.each([
      ["a new Customer's limit above the Regulars'", { newCustomerTotalMinor: 100_001 }],
      ["the Regulars' limit above the prepaid one", { regularTotalMinor: 250_001 }],
      ["every limit the wrong way round", { newCustomerTotalMinor: 250_000, regularTotalMinor: 100_000, prepaidTotalMinor: 50_000 }],
    ])("refuses %s as 'order' and saves nothing", async (_name, change) => {
      const result = await saveLimits(db, { ...DEFAULT_INPUT, ...change });

      expect(result).toEqual({ kind: "invalid", errors: ["order"] });
      expect(await db.select().from(settings)).toEqual([]);
    });

    it("accepts equal limits", async () => {
      const equal = { ...DEFAULT_INPUT, newCustomerTotalMinor: 80_000, regularTotalMinor: 80_000, prepaidTotalMinor: 80_000 };
      expect(await saveLimits(db, equal)).toEqual({ kind: "saved" });
    });

    it("does not say 'order' while a field is wrong", async () => {
      const result = await saveLimits(db, { ...DEFAULT_INPUT, newCustomerTotalMinor: 200_000, noShowDays: 0 });
      expect(result).toEqual({ kind: "invalid", errors: ["noShowDays"] });
    });
  });
});
