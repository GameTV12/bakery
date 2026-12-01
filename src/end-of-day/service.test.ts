import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { bakeRunOverrides, products, reservations, runResults, settings, standardSchedule } from "@/db/schema";
import { addDays, resetClock, setNow } from "@/lib/clock";
import { type Catalog, insertCatalog, insertReservation } from "../../tests/support/reservation-rows";
import { setWeekdayStock, updateRun } from "@/schedule/service";
import { eveningRuns, recordRunResult, suggestions } from "./service";

const db = getDb();
const TODAY = "2026-12-01"; // Tuesday, ISO weekday 2. Prague is UTC+1.
const TOMORROW = "2026-12-02";
const YESTERDAY = "2026-11-30";
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

let catalog: Catalog;
let rohlik: number; // 06:00, Counter Stock 60
let kolac: number; // 14:30, Counter Stock 40

beforeAll(async () => {
  catalog = await insertCatalog(db);
  ({ rohlik, kolac } = catalog);
});

beforeEach(async () => {
  await db.delete(reservations);
  await db.delete(runResults);
  await db.delete(bakeRunOverrides);
  await db.delete(standardSchedule);
  await db.delete(settings);
  await db.update(products).set({ madeToOrder: false });
  await db.insert(standardSchedule).values([
    { productId: rohlik, weekdays: EVERY_DAY, ovenTime: "06:00", cutoffHours: 12, counterStock: 60 },
    { productId: kolac, weekdays: EVERY_DAY, ovenTime: "14:30", cutoffHours: 2, counterStock: 40 },
  ]);
  setNow(`${TODAY}T22:00:00+01:00`);
});

afterEach(() => resetClock());

const save = (over: Partial<Parameters<typeof recordRunResult>[1]> = {}) =>
  recordRunResult(db, { productId: rohlik, date: TODAY, ovenTime: "06:00", leftover: 12, soldOutAt: null, ...over });

const storedResults = () => db.select().from(runResults);

describe("the Bake Runs to record in the evening", () => {
  it("are the runs of the day whose oven time has passed, by oven time, with the pieces left for the counter", async () => {
    setNow(`${TODAY}T22:00:00+01:00`);
    expect(await eveningRuns(db, TODAY, "cs")).toEqual([
      { productId: rohlik, name: "Rohlík", ovenTime: "06:00", counterStock: 60, counterPieces: 60, result: null },
      { productId: kolac, name: "Koláč", ovenTime: "14:30", counterStock: 40, counterPieces: 40, result: null },
    ]);
  });

  it("leaves out a run that is still in the oven or not yet baked", async () => {
    setNow(`${TODAY}T10:00:00+01:00`);
    expect((await eveningRuns(db, TODAY, "cs")).map((r) => r.ovenTime)).toEqual(["06:00"]);
    setNow(`${TODAY}T05:59:00+01:00`);
    expect(await eveningRuns(db, TODAY, "cs")).toEqual([]);
  });

  it("has nothing for tomorrow", async () => {
    expect(await eveningRuns(db, TOMORROW, "cs")).toEqual([]);
  });

  it("counts what late Reservations took: the Counter Stock is 60, the counter had 52", async () => {
    // Made at 08:00 on the day, after the Cutoff (18:00 the day before): it takes 8 from the Counter Stock.
    await insertReservation(db, catalog, { ovenTime: "06:00", items: [[rohlik, 8, 450]] });
    expect(await eveningRuns(db, TODAY, "cs")).toMatchObject([{ ovenTime: "06:00", counterStock: 60, counterPieces: 52 }, { ovenTime: "14:30" }]);
  });

  it("leaves out a run with nothing for the counter, and a made-to-order Product", async () => {
    await db.update(standardSchedule).set({ counterStock: 0 }).where(eq(standardSchedule.productId, kolac));
    expect((await eveningRuns(db, TODAY, "cs")).map((r) => r.productId)).toEqual([rohlik]);

    await db.update(products).set({ madeToOrder: true }).where(eq(products.id, rohlik));
    expect(await eveningRuns(db, TODAY, "cs")).toEqual([]);
  });

  it("gives a run its recorded result, also when the run has nothing for the counter any more", async () => {
    await save({ leftover: 12 });
    await db.update(standardSchedule).set({ counterStock: 0 }).where(eq(standardSchedule.productId, rohlik));
    await db.update(standardSchedule).set({ counterStock: 0 }).where(eq(standardSchedule.productId, kolac));

    expect(await eveningRuns(db, TODAY, "cs")).toEqual([
      // Today the numbers are read fresh, but a run with nothing for the counter keeps the ones it was recorded with.
      { productId: rohlik, name: "Rohlík", ovenTime: "06:00", counterStock: 60, counterPieces: 60, result: { leftover: 12, soldOutAt: null } },
    ]);
  });

  it("shows a past day with the numbers it was recorded with, although the Standard Schedule changed since", async () => {
    setNow(`${YESTERDAY}T22:00:00+01:00`);
    await save({ date: YESTERDAY, leftover: 12 });
    setNow(`${TODAY}T22:00:00+01:00`);
    await db.update(standardSchedule).set({ counterStock: 100 }).where(eq(standardSchedule.productId, rohlik));

    expect((await eveningRuns(db, YESTERDAY, "cs"))[0]).toEqual({
      productId: rohlik,
      name: "Rohlík",
      ovenTime: "06:00",
      counterStock: 60,
      counterPieces: 60,
      result: { leftover: 12, soldOutAt: null },
    });
    expect(await eveningRuns(db, TODAY, "cs")).toMatchObject([{ counterStock: 100, counterPieces: 100, result: null }, { ovenTime: "14:30" }]);
  });

  it("shows an unrecorded yesterday with the numbers it was baked with after the owner accepts a new number for every Monday", async () => {
    await setWeekdayStock(db, { productId: rohlik, weekday: 1, ovenTime: "06:00", counterStock: 80 });
    expect((await eveningRuns(db, YESTERDAY, "cs"))[0]).toMatchObject({ ovenTime: "06:00", counterStock: 60, counterPieces: 60 });
    await updateRun(db, (await db.select().from(standardSchedule).where(eq(standardSchedule.productId, kolac)))[0].id, {
      ovenTime: "14:30",
      weekdays: EVERY_DAY,
      cutoffHours: 2,
      counterStock: 70,
    });
    expect((await eveningRuns(db, YESTERDAY, "cs"))[1]).toMatchObject({ ovenTime: "14:30", counterStock: 40, counterPieces: 40 });
  });

  it("names the Product in the asked language", async () => {
    expect((await eveningRuns(db, TODAY, "en"))[0].name).toBe("Roll");
  });
});

describe("recording a Run Result", () => {
  it("stores the pieces left, with the numbers the run has today", async () => {
    await insertReservation(db, catalog, { ovenTime: "06:00", items: [[rohlik, 8, 450]] });
    expect(await save({ leftover: 12 })).toEqual({ kind: "saved" });
    expect(await storedResults()).toEqual([
      { productId: rohlik, bakeDate: TODAY, ovenTime: "06:00", counterStock: 60, counterPieces: 52, leftover: 12, soldOutAt: null },
    ]);
  });

  it("stores the time it sold out, and replaces an earlier answer of the same run", async () => {
    await save({ leftover: 12 });
    expect(await save({ leftover: null, soldOutAt: "11:00" })).toEqual({ kind: "saved" });
    expect(await storedResults()).toMatchObject([{ leftover: null, soldOutAt: "11:00" }]);

    await save({ leftover: 0 });
    expect(await storedResults()).toMatchObject([{ leftover: 0, soldOutAt: null }]);
  });

  it("takes 9:30 for 09:30", async () => {
    expect(await save({ leftover: null, soldOutAt: "9:30" })).toEqual({ kind: "saved" });
    expect(await storedResults()).toMatchObject([{ soldOutAt: "09:30" }]);
  });

  it("keeps the numbers of a past day on a second save, and refreshes today's", async () => {
    setNow(`${YESTERDAY}T22:00:00+01:00`);
    await save({ date: YESTERDAY, leftover: 12 });
    setNow(`${TODAY}T22:00:00+01:00`);
    await save({ leftover: 5 });
    await db.update(standardSchedule).set({ counterStock: 100 }).where(eq(standardSchedule.productId, rohlik));

    await save({ date: YESTERDAY, leftover: 20 });
    await save({ leftover: 6 });

    const [yesterday] = await db.select().from(runResults).where(eq(runResults.bakeDate, YESTERDAY));
    expect(yesterday).toMatchObject({ counterStock: 60, counterPieces: 60, leftover: 20 });
    const [today] = await db.select().from(runResults).where(eq(runResults.bakeDate, TODAY));
    expect(today).toMatchObject({ counterStock: 100, counterPieces: 100, leftover: 6 });
  });

  it("takes the 7 days before today and today, and nothing else", async () => {
    setNow(`${TODAY}T22:00:00+01:00`);
    expect(await save({ date: "2026-11-24" })).toEqual({ kind: "saved" });
    expect(await save({ date: "2026-11-23" })).toEqual({ kind: "invalid", errors: ["day"] });
    expect(await save({ date: TOMORROW })).toEqual({ kind: "invalid", errors: ["day"] });
    expect(await save({ date: "2026-02-30" })).toEqual({ kind: "invalid", errors: ["day"] });
    expect(await save({ date: "yesterday" })).toEqual({ kind: "invalid", errors: ["day"] });
    expect(await storedResults()).toHaveLength(1);
  });

  it.each<[string, { leftover: number | null; soldOutAt: string | null }, string[]]>([
    ["neither", { leftover: null, soldOutAt: null }, ["empty"]],
    ["both", { leftover: 3, soldOutAt: "11:00" }, ["both"]],
    ["more than the counter had", { leftover: 61, soldOutAt: null }, ["leftover"]],
    ["a negative number", { leftover: -1, soldOutAt: null }, ["leftover"]],
    ["a fraction", { leftover: 2.5, soldOutAt: null }, ["leftover"]],
    ["a number the form could not read", { leftover: Number.NaN, soldOutAt: null }, ["leftover"]],
    ["a time that is not a time", { leftover: null, soldOutAt: "abc" }, ["soldOutAt"]],
    ["25:00", { leftover: null, soldOutAt: "25:00" }, ["soldOutAt"]],
    ["before opening (09:00) of a run from 06:00", { leftover: null, soldOutAt: "08:59" }, ["soldOutAt"]],
    ["after closing (21:00)", { leftover: null, soldOutAt: "21:01" }, ["soldOutAt"]],
  ])("refuses %s", async (_name, fields, errors) => {
    expect(await save(fields)).toEqual({ kind: "invalid", errors });
    expect(await storedResults()).toEqual([]);
  });

  it("takes opening and closing themselves", async () => {
    expect(await save({ leftover: null, soldOutAt: "09:00" })).toEqual({ kind: "saved" });
    expect(await save({ leftover: null, soldOutAt: "21:00" })).toEqual({ kind: "saved" });
  });

  it("takes a time from the later of opening and the oven time: an afternoon run cannot sell out before it is baked", async () => {
    const afternoon = { productId: kolac, ovenTime: "14:30", leftover: null };
    expect(await save({ ...afternoon, soldOutAt: "14:29" })).toEqual({ kind: "invalid", errors: ["soldOutAt"] });
    expect(await save({ ...afternoon, soldOutAt: "14:30" })).toEqual({ kind: "saved" });
  });

  it("does not take a time in the future today, but takes it on a past day", async () => {
    setNow(`${TODAY}T12:00:00+01:00`);
    expect(await save({ leftover: null, soldOutAt: "12:01" })).toEqual({ kind: "invalid", errors: ["soldOutAt"] });
    expect(await save({ leftover: null, soldOutAt: "12:00" })).toEqual({ kind: "saved" });
    expect(await save({ date: YESTERDAY, leftover: null, soldOutAt: "20:00" })).toEqual({ kind: "saved" });
  });

  it("answers every wrong field of a form", async () => {
    expect(await save({ date: TOMORROW, leftover: 3, soldOutAt: "11:00" })).toEqual({ kind: "invalid", errors: ["day", "both"] });
    expect(await save({ leftover: 99, soldOutAt: "99:00" })).toEqual({ kind: "invalid", errors: ["both", "leftover", "soldOutAt"] });
  });

  it("answers not found for a run that is not one to record", async () => {
    expect(await save({ productId: 99_999 })).toEqual({ kind: "not_found" });
    expect(await save({ ovenTime: "07:00" })).toEqual({ kind: "not_found" });
    setNow(`${TODAY}T10:00:00+01:00`);
    expect(await save({ productId: kolac, ovenTime: "14:30" })).toEqual({ kind: "not_found" }); // not baked yet
    await db.update(products).set({ madeToOrder: true }).where(eq(products.id, rohlik));
    expect(await save()).toEqual({ kind: "not_found" });
    expect(await storedResults()).toEqual([]);
  });

  it("goes with its Product", async () => {
    const [{ categoryId }] = await db.select({ categoryId: products.categoryId }).from(products).limit(1);
    const [gone] = await db
      .insert(products)
      .values({ categoryId, slug: "zmizelo", name: { cs: "Zmizelo" }, description: { cs: "" }, priceMinor: 100 })
      .returning({ id: products.id });
    await db.insert(runResults).values({ productId: gone.id, bakeDate: TODAY, ovenTime: "06:00", counterStock: 5, counterPieces: 5, leftover: 1, soldOutAt: null });

    await db.delete(products).where(eq(products.id, gone.id));

    expect(await storedResults()).toEqual([]);
  });
});

describe("the suggestions of a day", () => {
  const NEXT_TUESDAY = "2026-12-08"; // today + 7; the same weekdays before it: 12-01, 11-24, 11-17, 11-10
  const result = (bakeDate: string, over: Partial<typeof runResults.$inferInsert> = {}) => ({
    productId: rohlik,
    bakeDate,
    ovenTime: "06:00",
    counterStock: 60,
    counterPieces: 60,
    leftover: null,
    soldOutAt: "11:00",
    ...over,
  });

  it("gives each run of the day the last four same weekdays, newest first, and the suggestion they point to", async () => {
    await db.insert(runResults).values([
      result("2026-12-01", { soldOutAt: null, leftover: 24 }),
      result("2026-11-24"),
      result("2026-11-17", { soldOutAt: "21:00" }),
      result("2026-11-10", { soldOutAt: null, leftover: 0 }),
      result("2026-11-03"), // five weeks ago: not counted
      result("2026-11-25"), // another weekday
    ]);

    const [rohlikRun, kolacRun] = await suggestions(db, NEXT_TUESDAY, "cs");

    expect(rohlikRun).toMatchObject({ productId: rohlik, name: "Rohlík", ovenTime: "06:00", standard: 60, counterStock: 60, overridden: false });
    expect(rohlikRun.history).toEqual([
      { date: "2026-12-01", counterStock: 60, counterPieces: 60, leftover: 24, soldOutAt: null },
      { date: "2026-11-24", counterStock: 60, counterPieces: 60, leftover: null, soldOutAt: "11:00" },
      { date: "2026-11-17", counterStock: 60, counterPieces: 60, leftover: null, soldOutAt: "21:00" },
      { date: "2026-11-10", counterStock: 60, counterPieces: 60, leftover: 0, soldOutAt: null },
    ]);
    // Demands 36, 85, 60 and 60.
    expect(rohlikRun.suggestion).toBe(60);
    expect(kolacRun).toMatchObject({ productId: kolac, history: [], suggestion: null });
  });

  it("points above the current number for a run that sold out at 11:00 and below it for one with 40% left", async () => {
    await db.insert(runResults).values(
      ["2026-12-01", "2026-11-24"].flatMap((date) => [
        result(date),
        result(date, { productId: kolac, ovenTime: "14:30", counterStock: 40, counterPieces: 40, soldOutAt: null, leftover: 16 }),
      ]),
    );
    const [rohlikRun, kolacRun] = await suggestions(db, NEXT_TUESDAY, "cs");
    expect(rohlikRun.suggestion).toBe(85);
    expect(kolacRun.suggestion).toBe(24);
  });

  it("gives no suggestion for fewer than two results", async () => {
    await db.insert(runResults).values(result("2026-12-01"));
    expect((await suggestions(db, NEXT_TUESDAY, "cs"))[0]).toMatchObject({ suggestion: null, history: [{ date: "2026-12-01" }] });
  });

  it("works from tomorrow to a week from today, with the numbers of that day", async () => {
    await db.insert(bakeRunOverrides).values({ productId: rohlik, bakeDate: TOMORROW, ovenTime: "06:00", counterStock: 45, cutoffHours: null });
    expect((await suggestions(db, TOMORROW, "cs"))[0]).toMatchObject({ standard: 60, counterStock: 45, overridden: true });
    expect(await suggestions(db, TODAY, "cs")).toEqual([]);
    expect(await suggestions(db, "2026-12-09", "cs")).toEqual([]);
    expect(await suggestions(db, "nonsense", "cs")).toEqual([]);
  });

  it("uses the opening hours of the settings", async () => {
    await db.insert(settings).values({ id: 1, opensAt: "07:00", closesAt: "13:00" });
    await db.insert(runResults).values([result("2026-12-01", { soldOutAt: "10:00" }), result("2026-11-24", { soldOutAt: "10:00" })]);
    // 07:00-13:00, 3 of 6 hours left: 60 * 1.25.
    expect((await suggestions(db, NEXT_TUESDAY, "cs"))[0].suggestion).toBe(75);
  });
  describe("whether there is something to accept, and the scope to offer", () => {
    // Rohlík 06:00, standard 60, Cutoff 12 h before the oven. Tomorrow's Cutoff has passed (now is 22:00), next Tuesday's has not.
    const OPEN_DAY = NEXT_TUESDAY;
    const LOCKED_DAY = TOMORROW;
    /** Two results a week apart that point to `suggestion`: 100 pieces were on the counter, `100 - suggestion` were left. */
    const pointTo = (date: string, suggestion: number) =>
      db
        .insert(runResults)
        .values([7, 14].map((back) => result(addDays(date, -back), { counterStock: 100, counterPieces: 100, soldOutAt: null, leftover: 100 - suggestion })));

    it.each([
      ["a plain day, the suggestion is new", OPEN_DAY, null, 80, { toAccept: true, defaultScope: "weekday" }],
      ["a plain day, the suggestion is the standard", OPEN_DAY, null, 60, { toAccept: false, defaultScope: "weekday" }],
      ["an own number, the suggestion is new", OPEN_DAY, 45, 80, { toAccept: true, defaultScope: "day" }],
      ["an own number, the suggestion is the own number", OPEN_DAY, 45, 45, { toAccept: true, defaultScope: "weekday" }],
      ["an own number, the suggestion is the standard", OPEN_DAY, 45, 60, { toAccept: true, defaultScope: "day" }],
      ["a locked day, the suggestion is new", LOCKED_DAY, null, 80, { toAccept: true, defaultScope: "weekday" }],
      ["a locked day, the suggestion is the standard", LOCKED_DAY, null, 60, { toAccept: false, defaultScope: "weekday" }],
      ["a locked day with an own number, the suggestion is the standard", LOCKED_DAY, 45, 60, { toAccept: false, defaultScope: "weekday" }],
      ["a locked day with an own number, the suggestion is the own number", LOCKED_DAY, 45, 45, { toAccept: true, defaultScope: "weekday" }],
    ] as const)("%s", async (_name, date, own, suggestion, expected) => {
      if (own !== null) await db.insert(bakeRunOverrides).values({ productId: rohlik, bakeDate: date, ovenTime: "06:00", counterStock: own, cutoffHours: null });
      await pointTo(date, suggestion);

      const [run] = await suggestions(db, date, "cs");

      expect(run.suggestion).toBe(suggestion);
      expect({ toAccept: run.toAccept, defaultScope: run.defaultScope }).toEqual(expected);
    });

    it("takes the card of a locked run away once the weekday is accepted, because a weekday accept never reaches it", async () => {
      await pointTo(LOCKED_DAY, 80);
      expect((await suggestions(db, LOCKED_DAY, "cs"))[0]).toMatchObject({ locked: true, toAccept: true });

      await setWeekdayStock(db, { productId: rohlik, weekday: 3, ovenTime: "06:00", counterStock: 80 });

      // Tomorrow's run kept its 60, the Standard Schedule says 80, and that is what the suggestion points to.
      expect((await suggestions(db, LOCKED_DAY, "cs"))[0]).toMatchObject({ standard: 80, counterStock: 60, suggestion: 80, toAccept: false });
    });
  });
});
