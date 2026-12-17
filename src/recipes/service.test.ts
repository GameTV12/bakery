import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { bakeRunOverrides, products, recipeIngredients, reservations, runResults, settings, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { type Catalog, insertCatalog, insertReservation } from "../../tests/support/reservation-rows";
import { getRecipe, ingredientNames, setRecipe, shoppingList } from "./service";

const db = getDb();
const TODAY = "2026-12-01"; // Tuesday
const TOMORROW = "2026-12-02";
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

let catalog: Catalog;
let rohlik: number; // Counter Stock 100 every day
let kolac: number; // Counter Stock 20 every day
let dort: number; // made to order, no Counter Stock

beforeAll(async () => {
  catalog = await insertCatalog(db);
  ({ rohlik, kolac } = catalog);
  const [category] = await db.select({ id: products.categoryId }).from(products).limit(1);
  const [cake] = await db
    .insert(products)
    .values({ slug: "dort", categoryId: category.id, name: { cs: "Dort" }, description: { cs: "" }, priceMinor: 90000, madeToOrder: true })
    .returning({ id: products.id });
  dort = cake.id;
});

beforeEach(async () => {
  await db.delete(reservations);
  await db.delete(runResults);
  await db.delete(bakeRunOverrides);
  await db.delete(standardSchedule);
  await db.delete(settings);
  await db.delete(recipeIngredients);
  await db.insert(standardSchedule).values([
    { productId: rohlik, weekdays: EVERY_DAY, ovenTime: "06:00", cutoffHours: 12, counterStock: 100 },
    { productId: kolac, weekdays: EVERY_DAY, ovenTime: "08:00", cutoffHours: 12, counterStock: 20 },
    { productId: dort, weekdays: EVERY_DAY, ovenTime: "09:00", cutoffHours: 48, counterStock: 0 },
  ]);
  setNow(`${TODAY}T10:00:00+01:00`);
});

afterEach(resetClock);

const FLOUR = (amount: number) => ({ name: "Mouka hladká", amount, unit: "g" });

describe("setRecipe and getRecipe", () => {
  it("stores the lines of a Product and reads them back in the order they were saved", async () => {
    const saved = await setRecipe(db, rohlik, [FLOUR(50), { name: "Vejce", amount: 0.5, unit: "ks" }, { name: "Mléko", amount: 12.25, unit: "ml" }]);

    expect(saved).toEqual({ kind: "saved" });
    expect(await getRecipe(db, rohlik)).toEqual([
      { name: "Mouka hladká", amount: 50, unit: "g" },
      { name: "Vejce", amount: 0.5, unit: "ks" },
      { name: "Mléko", amount: 12.25, unit: "ml" },
    ]);
    expect(await getRecipe(db, kolac)).toEqual([]);
  });

  it("replaces the whole recipe, and an empty list clears it", async () => {
    await setRecipe(db, rohlik, [FLOUR(50), { name: "Sůl", amount: 1, unit: "g" }]);
    await setRecipe(db, kolac, [FLOUR(80)]);

    await setRecipe(db, rohlik, [{ name: "Máslo", amount: 5, unit: "g" }]);
    expect(await getRecipe(db, rohlik)).toEqual([{ name: "Máslo", amount: 5, unit: "g" }]);
    expect(await getRecipe(db, kolac)).toEqual([FLOUR(80)]);

    expect(await setRecipe(db, rohlik, [])).toEqual({ kind: "saved" });
    expect(await getRecipe(db, rohlik)).toEqual([]);
  });

  it("trims the name", async () => {
    await setRecipe(db, rohlik, [{ ...FLOUR(50), name: "  Mouka hladká  " }]);
    expect(await getRecipe(db, rohlik)).toEqual([FLOUR(50)]);
  });

  it("is not found for a Product that is not there", async () => {
    expect(await setRecipe(db, 9999, [FLOUR(50)])).toEqual({ kind: "not_found" });
    expect(await db.select().from(recipeIngredients)).toEqual([]);
  });

  it("answers the codes of every wrong field and stores nothing", async () => {
    await setRecipe(db, rohlik, [FLOUR(50)]);
    const stored = async () => await getRecipe(db, rohlik);
    const bad = (lines: { name: string; amount: number; unit: string }[]) => setRecipe(db, rohlik, lines);

    expect(await bad([{ ...FLOUR(1), name: "" }])).toEqual({ kind: "invalid", errors: ["name"] });
    expect(await bad([{ ...FLOUR(1), name: "   " }])).toEqual({ kind: "invalid", errors: ["name"] });
    expect(await bad([{ ...FLOUR(1), name: "x".repeat(61) }])).toEqual({ kind: "invalid", errors: ["name"] });
    for (const amount of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, 10_001, 0.0005, 1.2345]) {
      expect(await bad([FLOUR(amount)]), String(amount)).toEqual({ kind: "invalid", errors: ["amount"] });
    }
    expect(await bad([{ ...FLOUR(1), unit: "kg" }])).toEqual({ kind: "invalid", errors: ["unit"] });
    expect(await bad([FLOUR(1), { ...FLOUR(2), name: "MOUKA hladká " }])).toEqual({ kind: "invalid", errors: ["duplicate"] });
    expect(await bad([{ name: "", amount: 0, unit: "x" }, FLOUR(1), FLOUR(2)])).toEqual({
      kind: "invalid",
      errors: ["name", "amount", "unit", "duplicate"],
    });

    expect(await stored()).toEqual([FLOUR(50)]);
  });

  it("accepts the limits: 60 characters, 10000, three decimals", async () => {
    const name = "x".repeat(60);
    expect(await setRecipe(db, rohlik, [{ name, amount: 10_000, unit: "g" }, { name: "Šafrán", amount: 0.001, unit: "g" }])).toEqual({ kind: "saved" });
    expect((await getRecipe(db, rohlik)).map((l) => l.amount)).toEqual([10_000, 0.001]);
  });
});

describe("ingredientNames", () => {
  it("lists each name once over all recipes, in Czech order", async () => {
    await setRecipe(db, rohlik, [FLOUR(50), { name: "Sůl", amount: 1, unit: "g" }]);
    await setRecipe(db, kolac, [{ ...FLOUR(80), name: "mouka hladká" }, { name: "Cukr", amount: 10, unit: "g" }]);

    const names = await ingredientNames(db);

    expect(names).toHaveLength(3);
    expect(names).toContain("Sůl");
    expect(names).toContain("Cukr");
    expect(names.filter((n) => n.toLowerCase() === "mouka hladká")).toHaveLength(1);
    expect(names.indexOf("Cukr")).toBeLessThan(names.indexOf("Sůl"));
  });
});

describe("shoppingList", () => {
  beforeEach(async () => {
    await setRecipe(db, rohlik, [FLOUR(50), { name: "Sůl", amount: 1, unit: "g" }]);
    await setRecipe(db, kolac, [FLOUR(80)]);
  });

  it("sums the total of every Bake Run of the days from tomorrow: 3 days of 100 rohlíků and 20 koláčů", async () => {
    const list = await shoppingList(db, { from: TOMORROW, days: 3, locale: "cs" });

    // 3 x (100 x 50 g + 20 x 80 g) = 3 x 6600 g
    expect(list.lines).toEqual([
      { name: "Mouka hladká", unit: "g", amount: 19800 },
      { name: "Sůl", unit: "g", amount: 300 },
    ]);
    expect(list.pieces).toEqual([
      { name: "Rohlík", pieces: 300 },
      { name: "Koláč", pieces: 60 },
    ]);
    expect(list.withoutRecipe).toEqual([]);
  });

  it("asks the database as often for 13 days as for 1", async () => {
    const spy = vi.spyOn(db, "select");
    await shoppingList(db, { from: TOMORROW, days: 1, locale: "cs" });
    const one = spy.mock.calls.length;
    spy.mockClear();

    await shoppingList(db, { from: TOMORROW, days: 13, locale: "cs" });

    expect(spy.mock.calls.length).toBe(one);
    spy.mockRestore();
  });

  it("counts the reserved pieces on top of the Counter Stock", async () => {
    await insertReservation(db, catalog, { pickupDate: TOMORROW, items: [[rohlik, 10, 450]], ovenTime: "06:00" });

    const list = await shoppingList(db, { from: TOMORROW, days: 1, locale: "cs" });

    expect(list.pieces).toEqual([
      { name: "Rohlík", pieces: 110 },
      { name: "Koláč", pieces: 20 },
    ]);
  });

  it("names the Products with pieces and no recipe, and leaves them out of the lines", async () => {
    await setRecipe(db, kolac, []);

    const list = await shoppingList(db, { from: TOMORROW, days: 1, locale: "cs" });

    expect(list.withoutRecipe).toEqual(["Koláč"]);
    expect(list.lines).toEqual([
      { name: "Mouka hladká", unit: "g", amount: 5000 },
      { name: "Sůl", unit: "g", amount: 100 },
    ]);
  });

  it("includes a made-to-order Reservation as soon as it comes in", async () => {
    await setRecipe(db, dort, [{ name: "Vejce", amount: 8, unit: "ks" }, FLOUR(500)]);
    const before = await shoppingList(db, { from: TOMORROW, days: 5, locale: "cs" });
    expect(before.pieces.map((p) => p.name)).toEqual(["Rohlík", "Koláč"]);

    await insertReservation(db, catalog, { pickupDate: "2026-12-04", items: [[dort, 2, 90000]], ovenTime: "09:00" });

    const after = await shoppingList(db, { from: TOMORROW, days: 5, locale: "cs" });
    expect(after.pieces).toContainEqual({ name: "Dort", pieces: 2 });
    expect(after.lines).toContainEqual({ name: "Vejce", unit: "ks", amount: 16 });
    expect(after.lines).toContainEqual({ name: "Mouka hladká", unit: "g", amount: before.lines[0].amount + 1000 });
    // A cake for a day outside the range is not in it.
    const shorter = await shoppingList(db, { from: TOMORROW, days: 2, locale: "cs" });
    expect(shorter.pieces.map((p) => p.name)).not.toContain("Dort");
  });

  it("does not count a cancelled Reservation of a made-to-order Product", async () => {
    await setRecipe(db, dort, [{ name: "Vejce", amount: 8, unit: "ks" }]);
    await insertReservation(db, catalog, { pickupDate: "2026-12-04", status: "cancelled", cancelledAt: new Date(`${TODAY}T09:00:00+01:00`), items: [[dort, 2, 90000]], ovenTime: "09:00" });

    const list = await shoppingList(db, { from: TOMORROW, days: 5, locale: "cs" });

    expect(list.pieces.map((p) => p.name)).not.toContain("Dort");
  });

  it("is empty when nothing is planned", async () => {
    await db.delete(standardSchedule);
    expect(await shoppingList(db, { from: TOMORROW, days: 7, locale: "cs" })).toEqual({ lines: [], pieces: [], withoutRecipe: [] });
  });

  it("names Products in the language asked", async () => {
    const list = await shoppingList(db, { from: TOMORROW, days: 1, locale: "en" });
    expect(list.pieces[0].name).toBe("Roll");
  });
});
