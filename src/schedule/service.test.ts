import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bakePlan } from "@/bake-plan/service";
import { loadAvailabilityInput } from "@/db/availability";
import { getDb } from "@/db/client";
import { lockBakeRuns } from "@/db/locks";
import { bakeRunOverrides, products, reservationItems, reservations, standardSchedule } from "@/db/schema";
import { bookableDates, earliestPickup, runFor } from "@/lib/availability";
import { resetClock, setNow } from "@/lib/clock";
import { type Catalog, insertCatalog, insertReservation, type NewRow } from "../../tests/support/reservation-rows";
import {
  addRun,
  clearDayStock,
  dayRuns,
  listSchedule,
  productSchedule,
  removeRun,
  type RunInput,
  setDayStock,
  setWeekdayStock,
  updateRun,
} from "./service";

const db = getDb();
const TODAY = "2026-12-01"; // Tuesday, ISO weekday 2. Prague is UTC+1.
const TOMORROW = "2026-12-02";
const YESTERDAY = "2026-11-30";
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

let catalog: Catalog;
let rohlik: number; // 4,50 Kč, "Roll" in English
let kolac: number;

beforeAll(async () => {
  catalog = await insertCatalog(db);
  ({ rohlik, kolac } = catalog);
});

beforeEach(async () => {
  await db.delete(reservations);
  await db.delete(standardSchedule);
  await db.delete(bakeRunOverrides);
  await db.update(products).set({ madeToOrder: false });
  setNow(`${TODAY}T10:00:00+01:00`);
});

afterEach(() => resetClock());

const input = (over: Partial<RunInput> = {}): RunInput => ({
  ovenTime: "14:30",
  weekdays: EVERY_DAY,
  cutoffHours: 2,
  counterStock: 60,
  ...over,
});

/** A Standard Schedule row of our own; returns its id. */
async function entry(productId: number, over: Partial<RunInput> = {}): Promise<number> {
  const { ovenTime, weekdays, cutoffHours, counterStock } = input(over);
  const [row] = await db
    .insert(standardSchedule)
    .values({ productId, ovenTime, weekdays, cutoffHours: cutoffHours!, counterStock: counterStock! })
    .returning({ id: standardSchedule.id });
  return row.id;
}

/** A Reservation of 8 Rohlíky from the 14:30 run, made at 09:00 on its pickup day by default. */
const reserve = (row: NewRow = {}) =>
  insertReservation(db, catalog, { ovenTime: "14:30", items: [[rohlik, 8, 450]], pickupTime: "15:30", ...row });

/** What the Customer sees: the run's state for a pickup at 15:30, as of `at`. */
async function availability(date: string, at: string, productId = rohlik) {
  const state = await loadAvailabilityInput(db, new Date(`${TODAY}T${at}:00+01:00`));
  return runFor(state, productId, { date, time: "15:30" });
}

/** What the baker sees: the run in the Bake Plan of `date`. */
async function planRun(date: string, ovenTime = "14:30", productId = rohlik) {
  return (await bakePlan(db, date)).runs.find((r) => r.productId === productId && r.ovenTime === ovenTime);
}

const runsOf = async (productId: number) => (await productSchedule(db, productId))!.runs;

describe("adding a run", () => {
  it("saves it for the Product, with the weekdays in order", async () => {
    const result = await addRun(db, rohlik, input({ ovenTime: "06:00", weekdays: [5, 1, 3], cutoffHours: 12, counterStock: 120 }));

    expect(result).toEqual({ kind: "saved" });
    expect(await runsOf(rohlik)).toEqual([
      { id: expect.any(Number), ovenTime: "06:00", weekdays: [1, 3, 5], cutoffHours: 12, counterStock: 120 },
    ]);
  });

  it("is in the availability and the Bake Plan at once", async () => {
    await addRun(db, rohlik, input());

    expect(await availability(TODAY, "10:00")).toMatchObject({ ovenTime: "14:30", counterStock: 60 });
    expect(await planRun(TODAY)).toMatchObject({ total: 60, counter: 60, locked: false });
  });

  it("does not touch another Product", async () => {
    await addRun(db, rohlik, input());
    expect(await runsOf(kolac)).toEqual([]);
  });

  it("says not_found for a Product that does not exist", async () => {
    expect(await addRun(db, 9999, input())).toEqual({ kind: "not_found" });
  });
});

describe("what a run may hold", () => {
  const cases: [string, Partial<RunInput>, string][] = [
    ["an oven time that is not a time", { ovenTime: "25:00" }, "ovenTime"],
    ["an oven time without its leading zero", { ovenTime: "9:00" }, "ovenTime"],
    ["an empty oven time", { ovenTime: "" }, "ovenTime"],
    ["no weekday", { weekdays: [] }, "weekdays"],
    ["weekday 0", { weekdays: [0, 1] }, "weekdays"],
    ["weekday 8", { weekdays: [8] }, "weekdays"],
    ["a weekday twice", { weekdays: [1, 1] }, "weekdays"],
    ["no Cutoff", { cutoffHours: null }, "cutoffHours"],
    ["a Cutoff of 0 hours", { cutoffHours: 0 }, "cutoffHours"],
    ["a Cutoff of 337 hours", { cutoffHours: 337 }, "cutoffHours"],
    ["a Cutoff of 1.5 hours", { cutoffHours: 1.5 }, "cutoffHours"],
    ["no Counter Stock", { counterStock: null }, "counterStock"],
    ["a negative Counter Stock", { counterStock: -1 }, "counterStock"],
    ["a Counter Stock of 10,000", { counterStock: 10_000 }, "counterStock"],
    ["a fractional Counter Stock", { counterStock: 2.5 }, "counterStock"],
  ];

  it.each(cases)("refuses %s", async (_name, change, error) => {
    expect(await addRun(db, rohlik, input(change))).toEqual({ kind: "invalid", errors: [error] });
    expect(await runsOf(rohlik)).toEqual([]);
  });

  it("accepts the edges: 00:00 and 23:59, a Cutoff of 1 and of 336 hours, Counter Stock 0 and 9999", async () => {
    expect(await addRun(db, rohlik, input({ ovenTime: "00:00", cutoffHours: 1, counterStock: 0 }))).toEqual({ kind: "saved" });
    expect(await addRun(db, rohlik, input({ ovenTime: "23:59", cutoffHours: 336, counterStock: 9999 }))).toEqual({ kind: "saved" });
  });

  it("reports every wrong field together, in the order of the form", async () => {
    const result = await addRun(db, rohlik, input({ counterStock: -1, ovenTime: "soon", weekdays: [], cutoffHours: 0 }));
    expect(result).toEqual({ kind: "invalid", errors: ["ovenTime", "weekdays", "cutoffHours", "counterStock"] });
  });

  it("gives a made-to-order Product no Counter Stock", async () => {
    await db.update(products).set({ madeToOrder: true }).where(eq(products.id, kolac));

    expect(await addRun(db, kolac, input({ ovenTime: "08:00", cutoffHours: 72, counterStock: 5 }))).toEqual({
      kind: "invalid",
      errors: ["madeToOrder"],
    });
    expect(await addRun(db, kolac, input({ ovenTime: "08:00", cutoffHours: 72, counterStock: 0 }))).toEqual({ kind: "saved" });
  });
});

describe("two runs at the same time", () => {
  const SATURDAY = "2026-12-05";
  const SUNDAY = "2026-12-06";

  it("are fine on different weekdays: that is how Counter Stock varies per weekday", async () => {
    await entry(rohlik, { ovenTime: "06:00", weekdays: [1, 2, 3, 4, 5], counterStock: 120 });

    expect(await addRun(db, rohlik, input({ ovenTime: "06:00", weekdays: [6, 7], counterStock: 200 }))).toEqual({
      kind: "saved",
    });
    expect(await runsOf(rohlik)).toHaveLength(2);
  });

  it("let a new run take its weekdays over: Saturday gets its own Counter Stock, the other days keep the old run", async () => {
    await entry(rohlik, { ovenTime: "14:30", weekdays: EVERY_DAY, counterStock: 60 });

    expect(await addRun(db, rohlik, input({ ovenTime: "14:30", weekdays: [6], counterStock: 100 }))).toEqual({ kind: "saved" });

    expect(await runsOf(rohlik)).toMatchObject([
      { weekdays: [1, 2, 3, 4, 5, 7], counterStock: 60 },
      { weekdays: [6], counterStock: 100 },
    ]);
    expect(await planRun(SATURDAY)).toMatchObject({ counter: 100 });
    expect(await availability(SATURDAY, "10:00")).toMatchObject({ counterStock: 100 });
    expect(await planRun(SUNDAY)).toMatchObject({ counter: 60 });
  });

  it("take over while a Reservation holds the run of that day: it still has its run", async () => {
    await entry(rohlik, { ovenTime: "14:30", weekdays: EVERY_DAY, counterStock: 60 });
    await reserve({ pickupDate: SATURDAY });

    expect(await addRun(db, rohlik, input({ ovenTime: "14:30", weekdays: [6], counterStock: 100 }))).toEqual({ kind: "saved" });

    expect(await planRun(SATURDAY)).toMatchObject({ counter: 100, reserved: 8 });
  });

  it("delete an entry that is left without weekdays, so saving the same run twice leaves one", async () => {
    await entry(rohlik, { ovenTime: "14:30", weekdays: [6], counterStock: 60 });

    await addRun(db, rohlik, input({ ovenTime: "14:30", weekdays: [6], counterStock: 100 }));
    await addRun(db, rohlik, input({ ovenTime: "14:30", weekdays: [6], counterStock: 100 }));

    expect(await runsOf(rohlik)).toMatchObject([{ weekdays: [6], counterStock: 100 }]);
  });

  it("let an edit take over too, and leave the entry that gave the weekday with the others", async () => {
    const weekdays = await entry(rohlik, { ovenTime: "14:30", weekdays: [1, 2, 3, 4, 5], counterStock: 60 });
    const weekend = await entry(rohlik, { ovenTime: "14:30", weekdays: [6, 7], counterStock: 90 });

    expect(await updateRun(db, weekend, input({ ovenTime: "14:30", weekdays: [5, 6, 7], counterStock: 90 }))).toEqual({
      kind: "saved",
    });

    expect(await runsOf(rohlik)).toMatchObject([
      { id: weekdays, weekdays: [1, 2, 3, 4], counterStock: 60 },
      { id: weekend, weekdays: [5, 6, 7], counterStock: 90 },
    ]);
  });

  it("leave another oven time and another Product alone", async () => {
    await entry(rohlik, { ovenTime: "06:00", weekdays: EVERY_DAY });
    await entry(kolac, { ovenTime: "14:30", weekdays: EVERY_DAY });

    await addRun(db, rohlik, input({ ovenTime: "14:30", weekdays: [6] }));

    expect(await runsOf(rohlik)).toMatchObject([{ ovenTime: "06:00", weekdays: EVERY_DAY }, { ovenTime: "14:30", weekdays: [6] }]);
    expect(await runsOf(kolac)).toMatchObject([{ ovenTime: "14:30", weekdays: EVERY_DAY }]);
  });

  it("keep the numbers of a day that is past its Cutoff when its weekday is taken over", async () => {
    await entry(rohlik, { ovenTime: "14:30", weekdays: EVERY_DAY, cutoffHours: 2, counterStock: 60 });
    await reserve({ createdAt: new Date(`${TODAY}T09:00:00+01:00`) });
    setNow(`${TODAY}T13:00:00+01:00`); // Tuesday, the Cutoff was at 12:30

    await addRun(db, rohlik, input({ ovenTime: "14:30", weekdays: [2], cutoffHours: 2, counterStock: 100 }));

    expect(await planRun(TODAY)).toMatchObject({ total: 68, counter: 60, locked: true });
    expect(await planRun("2026-12-08")).toMatchObject({ total: 100, counter: 100 }); // next Tuesday
  });
});

describe("changing a run before its Cutoff", () => {
  it("shows the new numbers in the availability and the Bake Plan at once", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    await reserve({ createdAt: new Date(`${TODAY}T09:00:00+01:00`) });

    const result = await updateRun(db, id, input({ ovenTime: "14:30", cutoffHours: 1, counterStock: 100 }));

    expect(result).toEqual({ kind: "saved" });
    expect(await runsOf(rohlik)).toEqual([{ id, ovenTime: "14:30", weekdays: EVERY_DAY, cutoffHours: 1, counterStock: 100 }]);
    expect(await availability(TODAY, "10:00")).toMatchObject({ counterStock: 100, cutoffAt: new Date(`${TODAY}T13:30:00+01:00`) });
    expect(await planRun(TODAY)).toMatchObject({ total: 108, counter: 100, reserved: 8, locked: false });
  });

  it("says not_found for a run that does not exist, and an invalid edit changes nothing", async () => {
    const id = await entry(rohlik);

    expect(await updateRun(db, 9999, input())).toEqual({ kind: "not_found" });
    expect(await updateRun(db, id, input({ counterStock: -5, cutoffHours: 0 }))).toEqual({
      kind: "invalid",
      errors: ["cutoffHours", "counterStock"],
    });
    expect(await runsOf(rohlik)).toMatchObject([{ cutoffHours: 2, counterStock: 60 }]);
  });

  it("keeps a made-to-order Product at Counter Stock 0", async () => {
    await db.update(products).set({ madeToOrder: true }).where(eq(products.id, kolac));
    const id = await entry(kolac, { ovenTime: "08:00", cutoffHours: 72, counterStock: 0 });

    expect(await updateRun(db, id, input({ ovenTime: "08:00", cutoffHours: 72, counterStock: 3 }))).toEqual({
      kind: "invalid",
      errors: ["madeToOrder"],
    });
  });
});

describe("removing a run", () => {
  it("takes effect at once, also for a run past its Cutoff that nobody reserved from", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    setNow(`${TODAY}T13:00:00+01:00`); // the Cutoff was at 12:30
    expect(await planRun(TODAY)).toMatchObject({ locked: true });

    expect(await removeRun(db, id)).toEqual({ kind: "saved" });

    expect(await planRun(TODAY)).toBeUndefined();
  });

  it("takes it out of the availability and the Bake Plan", async () => {
    const id = await entry(rohlik);

    expect(await removeRun(db, id)).toEqual({ kind: "saved" });

    expect(await runsOf(rohlik)).toEqual([]);
    expect(await availability(TODAY, "10:00")).toBeNull();
    expect(await planRun(TODAY)).toBeUndefined();
  });

  it("says not_found for a run that does not exist", async () => {
    expect(await removeRun(db, 9999)).toEqual({ kind: "not_found" });
  });
});

describe("a change that would leave a Reservation without its Bake Run", () => {
  it.each(["pending", "confirmed", "picked_up"] as const)("refuses removing a run that holds a %s Reservation of today", async (status) => {
    const id = await entry(rohlik);
    await reserve({ status });

    expect(await removeRun(db, id)).toEqual({ kind: "invalid", errors: ["reserved"] });
    expect(await runsOf(rohlik)).toHaveLength(1);
  });

  it("refuses removing a run that holds a Reservation of a later day", async () => {
    const id = await entry(rohlik);
    await reserve({ pickupDate: "2026-12-10" });

    expect(await removeRun(db, id)).toEqual({ kind: "invalid", errors: ["reserved"] });
  });

  it("lets a run go when its Reservations are cancelled, or were for yesterday", async () => {
    const id = await entry(rohlik);
    await reserve({ status: "cancelled" });
    await reserve({ pickupDate: YESTERDAY });

    expect(await removeRun(db, id)).toEqual({ kind: "saved" });
  });

  it("lets a run go when the Reservations hold another run of the same Product", async () => {
    const early = await entry(rohlik, { ovenTime: "06:00" });
    await entry(rohlik, { ovenTime: "14:30" });
    await reserve({ ovenTime: "14:30" });

    expect(await removeRun(db, early)).toEqual({ kind: "saved" });
  });

  it("lets a run go when the Reservation is for another Product", async () => {
    const id = await entry(rohlik);
    await entry(kolac);
    await reserve({ items: [[kolac, 1, 2500]] });

    expect(await removeRun(db, id)).toEqual({ kind: "saved" });
  });

  it("does not hold back a run that never served the Reservation's oven time", async () => {
    const id = await entry(rohlik, { ovenTime: "06:00" });
    await reserve({ ovenTime: "07:00" }); // no entry at 07:00: nothing is lost with 06:00

    expect(await removeRun(db, id)).toEqual({ kind: "saved" });
  });

  it("refuses moving the run to another oven time", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30" });
    await reserve({});

    expect(await updateRun(db, id, input({ ovenTime: "15:00" }))).toEqual({ kind: "invalid", errors: ["reserved"] });
    expect(await runsOf(rohlik)).toMatchObject([{ ovenTime: "14:30" }]);
  });

  it("refuses dropping the weekday of a Reservation, and allows dropping another", async () => {
    const id = await entry(rohlik, { weekdays: EVERY_DAY });
    await reserve({ pickupDate: "2026-12-03" }); // a Thursday

    expect(await updateRun(db, id, input({ weekdays: [1, 2, 3, 5, 6, 7] }))).toEqual({ kind: "invalid", errors: ["reserved"] });
    expect(await updateRun(db, id, input({ weekdays: [1, 2, 3, 4, 5, 6] }))).toEqual({ kind: "saved" });
  });

  it("allows an edit that keeps the run while it holds Reservations", async () => {
    const id = await entry(rohlik);
    await reserve({});

    expect(await updateRun(db, id, input({ counterStock: 80, cutoffHours: 3 }))).toEqual({ kind: "saved" });
    expect(await planRun(TODAY)).toMatchObject({ reserved: 8 });
  });

  it("allows moving the run when another entry of the Product still bakes at that oven time on that day", async () => {
    const weekdays = await entry(rohlik, { weekdays: [1, 2, 3, 4, 5] });
    await entry(rohlik, { weekdays: [6, 7] });
    await reserve({ pickupDate: "2026-12-05" }); // a Saturday: the weekend entry serves it

    expect(await updateRun(db, weekdays, input({ ovenTime: "15:00", weekdays: [1, 2, 3, 4, 5] }))).toEqual({ kind: "saved" });
  });
});

describe("winding a run down (what the 'reserved' error tells the owner to do)", () => {
  it.each(["00:00", "10:00", "14:29"])("the longest Cutoff and Counter Stock 0, set at %s, stop new Reservations on every bookable day", async (time) => {
    const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    await reserve({ pickupDate: "2026-12-10" });
    setNow(`${TODAY}T${time}:00+01:00`);
    const at = new Date(`${TODAY}T${time}:00+01:00`);
    // Today's run is final from 12:30 on and keeps its numbers, so look at the days after today.
    const later = bookableDates({ now: at }).slice(1);
    expect(later).toHaveLength(13);

    expect(await updateRun(db, id, input({ cutoffHours: 336, counterStock: 0 }))).toEqual({ kind: "saved" });

    const state = await loadAvailabilityInput(db, at);
    for (const date of later) expect(runFor(state, rohlik, { date, time: "15:30" })?.available, date).toBe(0);
    expect(earliestPickup(state, [{ productId: rohlik, quantity: 1 }], { date: TOMORROW, time: "09:00" })).toBeNull();
    // The Reservation that is there keeps its pieces.
    expect(await planRun("2026-12-10")).toMatchObject({ total: 8, reserved: 8 });
  });
});

describe("a run that is past its Cutoff is final", () => {
  // The worked example: Rohlík 14:30 daily, Cutoff 2 h (12:30), Counter Stock 60, 8 pieces reserved
  // before the Cutoff for today. The owner then edits the entry to Counter Stock 100 and Cutoff 1 h.
  const setUp = async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    await reserve({ createdAt: new Date(`${TODAY}T09:00:00+01:00`) });
    return id;
  };
  const edit = (id: number, over: Partial<RunInput> = {}) => updateRun(db, id, input({ cutoffHours: 1, counterStock: 100, ...over }));

  it("leaves today's run as it was after the Cutoff, and gives tomorrow's the new numbers", async () => {
    const id = await setUp();
    setNow(`${TODAY}T13:00:00+01:00`);

    expect(await edit(id)).toEqual({ kind: "saved" });

    expect(await planRun(TODAY)).toMatchObject({ total: 68, counter: 60, reserved: 8, locked: true });
    expect(await availability(TODAY, "13:00")).toMatchObject({ counterStock: 60, available: 30 });
    expect(await planRun(TOMORROW)).toMatchObject({ total: 100, counter: 100, locked: false });
  });

  it("changes today's run too when the edit comes before the Cutoff", async () => {
    const id = await setUp();
    setNow(`${TODAY}T12:00:00+01:00`);

    expect(await edit(id)).toEqual({ kind: "saved" });

    // The new Cutoff is 13:30, so the 8 reserved pieces are still before it.
    expect(await planRun(TODAY)).toMatchObject({ total: 108, counter: 100, locked: false });
  });

  it("fixes a run at the minute of its Cutoff, because the Cutoff moment itself counts as after", async () => {
    const id = await setUp();
    setNow(`${TODAY}T12:30:00+01:00`);

    await edit(id);

    expect(await planRun(TODAY)).toMatchObject({ total: 68, counter: 60, locked: true });
  });

  it("keeps the numbers of a run that nobody has reserved from, and tells the day's run list so", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    setNow(`${TODAY}T13:00:00+01:00`);

    await edit(id);

    expect(await dayRuns(db, TODAY)).toMatchObject([{ standard: 100, counterStock: 60, overridden: true, locked: true }]);
    expect(await dayRuns(db, TOMORROW)).toMatchObject([{ standard: 100, counterStock: 100, overridden: false, locked: false }]);
  });

  it("does not disturb the kept numbers when the entry is edited again", async () => {
    const id = await setUp();
    setNow(`${TODAY}T13:00:00+01:00`);
    await edit(id);

    await edit(id, { cutoffHours: 3, counterStock: 200 });

    expect(await planRun(TODAY)).toMatchObject({ total: 68, counter: 60, locked: true });
    expect(await availability(TODAY, "13:00")).toMatchObject({ counterStock: 60, available: 30 });
    expect(await planRun(TOMORROW)).toMatchObject({ total: 200, counter: 200 });
  });

  it("freezes a day that has its own Counter Stock with that number and the old Cutoff", async () => {
    const id = await setUp();
    setNow(`${TODAY}T12:00:00+01:00`);
    await setDayStock(db, { productId: rohlik, date: TODAY, ovenTime: "14:30", counterStock: 50 });
    setNow(`${TODAY}T13:00:00+01:00`);

    await edit(id);

    expect(await planRun(TODAY)).toMatchObject({ total: 58, counter: 50, locked: true });
  });

  it("freezes only the days the entry bakes on both before and after the change", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", weekdays: [2, 3], cutoffHours: 2, counterStock: 60 });
    setNow(`${TODAY}T13:00:00+01:00`);

    await updateRun(db, id, input({ weekdays: [2, 4], counterStock: 100 })); // Wednesday goes, Thursday comes

    expect(await planRun(TODAY)).toMatchObject({ total: 60, locked: true }); // Tuesday: frozen
    expect(await planRun(TOMORROW)).toBeUndefined(); // Wednesday: no run
    expect(await planRun("2026-12-03")).toMatchObject({ total: 100 }); // Thursday: new
  });

  it("freezes nothing when the numbers stay the same", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", weekdays: [2, 3], cutoffHours: 2, counterStock: 60 });
    setNow(`${TODAY}T13:00:00+01:00`);

    await updateRun(db, id, input({ weekdays: [2, 3, 4] }));

    expect(await dayRuns(db, TODAY)).toMatchObject([{ overridden: false }]);
  });

  it("does not freeze a run that moves to another oven time: it is another run", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    setNow(`${TODAY}T13:00:00+01:00`);

    await updateRun(db, id, input({ ovenTime: "16:00", counterStock: 70 }));

    expect(await dayRuns(db, TODAY)).toMatchObject([{ ovenTime: "16:00", counterStock: 70, overridden: false }]);
  });
});

describe("the days before today are final too", () => {
  // Yesterday (Monday) was baked with 60 and nobody recorded its Run Result yet: a change of the schedule must not reach it.
  const setUp = () => entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
  const MONDAY = 1;

  it("keeps yesterday's numbers when a weekday's Counter Stock changes", async () => {
    await setUp();

    await setWeekdayStock(db, { productId: rohlik, weekday: MONDAY, ovenTime: "14:30", counterStock: 80 });

    expect(await planRun(YESTERDAY)).toMatchObject({ counter: 60, locked: true });
    expect(await planRun("2026-12-07")).toMatchObject({ counter: 80 });
  });

  it("keeps the numbers of the last 7 days when an entry is edited, and nothing older", async () => {
    const id = await setUp();

    await updateRun(db, id, input({ counterStock: 90 }));

    expect(await planRun("2026-11-24")).toMatchObject({ counter: 60 }); // 7 days back
    expect(await planRun("2026-11-23")).toMatchObject({ counter: 90 }); // 8 days back
  });

  it("keeps a past day's own number", async () => {
    await setUp();
    await db.insert(bakeRunOverrides).values({ productId: rohlik, bakeDate: YESTERDAY, ovenTime: "14:30", counterStock: 50, cutoffHours: null });

    await setWeekdayStock(db, { productId: rohlik, weekday: MONDAY, ovenTime: "14:30", counterStock: 80 });

    expect(await planRun(YESTERDAY)).toMatchObject({ counter: 50 });
  });
});

describe("a run that is removed takes its day's own numbers with it", () => {
  it("starts a run that is added again from its own numbers, not from the ones left behind", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await setDayStock(db, { productId: rohlik, date: TOMORROW, ovenTime: "14:30", counterStock: 5 });

    await removeRun(db, id);
    await addRun(db, rohlik, input({ ovenTime: "14:30", counterStock: 70 }));

    expect(await planRun(TOMORROW)).toMatchObject({ counter: 70 });
  });

  it("does the same for a weekday that is dropped and added again", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", weekdays: EVERY_DAY, counterStock: 60 });
    await setDayStock(db, { productId: rohlik, date: TOMORROW, ovenTime: "14:30", counterStock: 5 }); // a Wednesday

    await updateRun(db, id, input({ weekdays: [1, 2, 4, 5, 6, 7] }));
    await updateRun(db, id, input({ weekdays: EVERY_DAY }));

    expect(await planRun(TOMORROW)).toMatchObject({ counter: 60 });
  });

  it("does the same for a run that moves to another oven time and back", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await setDayStock(db, { productId: rohlik, date: TOMORROW, ovenTime: "14:30", counterStock: 5 });

    await updateRun(db, id, input({ ovenTime: "15:00" }));
    await updateRun(db, id, input({ ovenTime: "14:30" }));

    expect(await planRun(TOMORROW)).toMatchObject({ counter: 60 });
  });

  it("leaves the numbers of a past day, so its Bake Plan stays right", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await db.insert(bakeRunOverrides).values({ productId: rohlik, bakeDate: YESTERDAY, ovenTime: "14:30", counterStock: 40, cutoffHours: null });

    await removeRun(db, id);
    await addRun(db, rohlik, input({ ovenTime: "14:30", counterStock: 70 }));

    expect(await planRun(YESTERDAY)).toMatchObject({ counter: 40 });
  });

  it("leaves the numbers of another Product alone", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30" });
    await entry(kolac, { ovenTime: "14:30", counterStock: 60 });
    await setDayStock(db, { productId: kolac, date: TOMORROW, ovenTime: "14:30", counterStock: 5 });

    await removeRun(db, id);

    expect(await planRun(TOMORROW, "14:30", kolac)).toMatchObject({ counter: 5 });
  });
});

describe("the Counter Stock of one day", () => {
  const setStock = (counterStock: number | null, over: Partial<{ productId: number; date: string; ovenTime: string }> = {}) =>
    setDayStock(db, { productId: rohlik, date: TODAY, ovenTime: "14:30", counterStock, ...over });

  it("changes that day only, at once, also after the Cutoff: 60 -> 40 gives 20 available", async () => {
    await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    setNow(`${TODAY}T13:00:00+01:00`); // the Cutoff was at 12:30
    expect(await availability(TODAY, "13:00")).toMatchObject({ counterStock: 60, available: 30 });

    expect(await setStock(40)).toEqual({ kind: "saved" });

    expect(await availability(TODAY, "13:00")).toMatchObject({ counterStock: 40, available: 20 });
    expect(await planRun(TODAY)).toMatchObject({ total: 40, counter: 40 });
    expect(await availability(TOMORROW, "13:00")).toMatchObject({ counterStock: 60 });
    expect(await planRun(TOMORROW)).toMatchObject({ total: 60 });
  });

  it("can be set again, and cleared: the day follows the Standard Schedule again", async () => {
    await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await setStock(40);
    await setStock(45);
    expect(await planRun(TODAY)).toMatchObject({ counter: 45 });

    expect(await clearDayStock(db, { productId: rohlik, date: TODAY, ovenTime: "14:30" })).toEqual({ kind: "saved" });

    expect(await planRun(TODAY)).toMatchObject({ counter: 60 });
    expect(await dayRuns(db, TODAY)).toMatchObject([{ overridden: false }]);
  });

  it("keeps the Cutoff of a day that was fixed, and follows the entry's Cutoff on a day that was not", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
    await setStock(10, { date: TOMORROW });
    setNow(`${TODAY}T13:00:00+01:00`);
    await updateRun(db, id, input({ cutoffHours: 1, counterStock: 100 })); // fixes today at Cutoff 2 h

    await setStock(40); // today

    expect(await planRun(TODAY)).toMatchObject({ locked: true, counter: 40, cutoffAt: new Date(`${TODAY}T12:30:00+01:00`) });
    expect(await planRun(TOMORROW)).toMatchObject({ counter: 10, cutoffAt: new Date(`${TOMORROW}T13:30:00+01:00`) });
  });

  it("is still the day's number when the entry is edited, because it is the owner's correction", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await setStock(50, { date: TOMORROW });

    await updateRun(db, id, input({ counterStock: 100 }));

    expect(await planRun(TOMORROW)).toMatchObject({ counter: 50 });
    expect(await planRun("2026-12-03")).toMatchObject({ counter: 100 });
  });

  it("accepts a day up to 365 days ahead and Counter Stock 0 and 9999", async () => {
    await entry(rohlik, { ovenTime: "14:30" });
    expect(await setStock(0, { date: "2027-12-01" })).toEqual({ kind: "saved" });
    expect(await setStock(9999)).toEqual({ kind: "saved" });
  });

  it.each([
    ["a day before today", { date: YESTERDAY }, 10, ["day"]],
    ["a day more than 365 days ahead", { date: "2027-12-02" }, 10, ["day"]],
    ["a date that does not exist", { date: "2026-02-30" }, 10, ["day"]],
    ["text that is not a date", { date: "tomorrow" }, 10, ["day"]],
    ["no number", {}, null, ["counterStock"]],
    ["a negative number", {}, -1, ["counterStock"]],
    ["10,000 pieces", {}, 10_000, ["counterStock"]],
    ["both a wrong day and a wrong number", { date: YESTERDAY }, -1, ["day", "counterStock"]],
  ])("refuses %s", async (_name, change, counterStock, errors) => {
    await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });

    expect(await setStock(counterStock, change)).toEqual({ kind: "invalid", errors });
    expect(await planRun(TODAY)).toMatchObject({ counter: 60 });
  });

  it("gives a made-to-order Product no Counter Stock", async () => {
    await db.update(products).set({ madeToOrder: true }).where(eq(products.id, kolac));
    await entry(kolac, { ovenTime: "08:00", cutoffHours: 72, counterStock: 0 });

    const result = await setDayStock(db, { productId: kolac, date: "2026-12-10", ovenTime: "08:00", counterStock: 4 });

    expect(result).toEqual({ kind: "invalid", errors: ["madeToOrder"] });
  });

  it("is not found when the Product has no run at that oven time on that weekday, or no such Product", async () => {
    await entry(rohlik, { ovenTime: "14:30", weekdays: [1, 2, 3, 4, 5] });

    expect(await setStock(10, { ovenTime: "15:00" })).toEqual({ kind: "not_found" });
    expect(await setStock(10, { date: "2026-12-05" })).toEqual({ kind: "not_found" }); // a Saturday
    expect(await setStock(10, { productId: 9999 })).toEqual({ kind: "not_found" });
  });

  it("clears nothing when the day has no numbers of its own, or is in the past", async () => {
    await entry(rohlik, { ovenTime: "14:30" });
    await db.insert(bakeRunOverrides).values({ productId: rohlik, bakeDate: YESTERDAY, ovenTime: "14:30", counterStock: 1, cutoffHours: null });

    expect(await clearDayStock(db, { productId: rohlik, date: TODAY, ovenTime: "14:30" })).toEqual({ kind: "not_found" });
    expect(await clearDayStock(db, { productId: rohlik, date: YESTERDAY, ovenTime: "14:30" })).toEqual({ kind: "not_found" });
    expect(await clearDayStock(db, { productId: rohlik, date: "soon", ovenTime: "14:30" })).toEqual({ kind: "not_found" });
    expect(await planRun(YESTERDAY)).toMatchObject({ counter: 1 });
  });
  describe("going back to the standard", () => {
    const clear = () => clearDayStock(db, { productId: rohlik, date: TODAY, ovenTime: "14:30" });

    it("is refused for a day that a schedule edit fixed after its Cutoff, and changes nothing", async () => {
      const id = await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
      setNow(`${TODAY}T13:00:00+01:00`);
      await updateRun(db, id, input({ cutoffHours: 1, counterStock: 100 }));

      expect(await clear()).toEqual({ kind: "invalid", errors: ["final"] });

      expect(await planRun(TODAY)).toMatchObject({ total: 60, counter: 60, locked: true });
    });

    it("is refused for a number set by hand once the Cutoff has passed", async () => {
      await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
      setNow(`${TODAY}T12:00:00+01:00`);
      await setStock(40);
      setNow(`${TODAY}T13:00:00+01:00`);

      expect(await clear()).toEqual({ kind: "invalid", errors: ["final"] });

      expect(await planRun(TODAY)).toMatchObject({ counter: 40 });
    });

    it("still works before the Cutoff, and setting a number is still allowed after it", async () => {
      await entry(rohlik, { ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });
      setNow(`${TODAY}T12:00:00+01:00`);
      await setStock(40);

      expect(await clear()).toEqual({ kind: "saved" });

      setNow(`${TODAY}T13:00:00+01:00`);
      expect(await setStock(45)).toEqual({ kind: "saved" });
    });
  });
});

describe("the runs of a day", () => {
  it("lists them by oven time and then menu order, with Counter Stock 0 included and made-to-order Products left out", async () => {
    await db.update(products).set({ madeToOrder: true }).where(eq(products.id, kolac));
    await entry(kolac, { ovenTime: "06:00", cutoffHours: 72, counterStock: 0 });
    await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await entry(rohlik, { ovenTime: "06:00", cutoffHours: 12, counterStock: 0 });
    await entry(rohlik, { ovenTime: "07:00", weekdays: [3], counterStock: 5 }); // Wednesday only

    expect(await dayRuns(db, TODAY)).toEqual([
      {
        productId: rohlik,
        name: "Rohlík",
        ovenTime: "06:00",
        cutoffAt: new Date("2026-11-30T18:00:00+01:00"),
        locked: true,
        standard: 0,
        counterStock: 0,
        overridden: false,
      },
      {
        productId: rohlik,
        name: "Rohlík",
        ovenTime: "14:30",
        cutoffAt: new Date(`${TODAY}T12:30:00+01:00`),
        locked: false,
        standard: 60,
        counterStock: 60,
        overridden: false,
      },
    ]);
  });

  it("shows a day's own Counter Stock next to the standard one, in the asked language", async () => {
    await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await setDayStock(db, { productId: rohlik, date: TODAY, ovenTime: "14:30", counterStock: 40 });

    expect(await dayRuns(db, TODAY, "en")).toMatchObject([{ name: "Roll", standard: 60, counterStock: 40, overridden: true }]);
  });

  it("is empty for a day when no run is baked", async () => {
    await entry(rohlik, { weekdays: [1] });
    expect(await dayRuns(db, TODAY)).toEqual([]);
  });
});

describe("reading the schedule", () => {
  it("gives a Product with its runs by oven time and then id, in the asked language", async () => {
    const late = await entry(rohlik, { ovenTime: "14:30", weekdays: [1, 2] });
    const early = await entry(rohlik, { ovenTime: "06:00" });
    const second = await entry(rohlik, { ovenTime: "14:30", weekdays: [6, 7] });

    const product = await productSchedule(db, rohlik, "en");

    expect(product).toMatchObject({ id: rohlik, name: "Roll", madeToOrder: false });
    expect(product!.runs.map((r) => r.id)).toEqual([early, late, second]);
  });

  it("says null for a Product that does not exist", async () => {
    expect(await productSchedule(db, 9999)).toBeNull();
  });

  it("lists every Product by category, also one without runs", async () => {
    await entry(rohlik, { ovenTime: "06:00" });

    const list = await listSchedule(db);

    expect(list).toEqual([
      {
        categoryId: expect.any(Number),
        category: "Pečivo",
        products: [
          { id: rohlik, name: "Rohlík", madeToOrder: false, runs: [expect.objectContaining({ ovenTime: "06:00" })] },
          { id: kolac, name: "Koláč", madeToOrder: false, runs: [] },
        ],
      },
    ]);
  });
});

describe("taking turns with a Product being made to order", () => {
  /** Runs `start` while another transaction holds the Product row and makes the Product made to order, then commits. */
  async function whileMadeToOrder<T>(productId: number, start: () => Promise<T>): Promise<T> {
    let pending: Promise<T> | undefined;
    await db.transaction(async (tx) => {
      await tx.select().from(products).where(eq(products.id, productId)).for("update");
      pending = start(); // has to wait for the Product row ...
      await tx.update(products).set({ madeToOrder: true }).where(eq(products.id, productId));
      await new Promise((resolve) => setTimeout(resolve, 100));
    }); // ... and sees a made-to-order Product once it is committed.
    return pending!;
  }

  it("refuses a run with Counter Stock that is added while the Product is made to order", async () => {
    const result = await whileMadeToOrder(kolac, () => addRun(db, kolac, input({ ovenTime: "08:00", counterStock: 5 })));

    expect(result).toEqual({ kind: "invalid", errors: ["madeToOrder"] });
    expect(await runsOf(kolac)).toEqual([]);
  });

  it("refuses Counter Stock in an edit of a run", async () => {
    const id = await entry(kolac, { ovenTime: "08:00", counterStock: 5 });

    const result = await whileMadeToOrder(kolac, () => updateRun(db, id, input({ ovenTime: "08:00", counterStock: 5 })));

    expect(result).toEqual({ kind: "invalid", errors: ["madeToOrder"] });
  });

  it("refuses Counter Stock for one day", async () => {
    await entry(kolac, { ovenTime: "08:00", counterStock: 5 });

    const result = await whileMadeToOrder(kolac, () =>
      setDayStock(db, { productId: kolac, date: TOMORROW, ovenTime: "08:00", counterStock: 4 }),
    );

    expect(result).toEqual({ kind: "invalid", errors: ["madeToOrder"] });
  });
});

describe("taking turns with another change of one day", () => {
  it("clears a day's number only when it is still there after the lock of the day is free", async () => {
    await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await setDayStock(db, { productId: rohlik, date: TOMORROW, ovenTime: "14:30", counterStock: 5 });
    let clearing: ReturnType<typeof clearDayStock> | undefined;

    await db.transaction(async (tx) => {
      await lockBakeRuns(tx, [{ productId: rohlik, date: TOMORROW }]);
      clearing = clearDayStock(db, { productId: rohlik, date: TOMORROW, ovenTime: "14:30" }); // waits for the lock
      await tx.delete(bakeRunOverrides).where(eq(bakeRunOverrides.productId, rohlik)); // someone else got there first
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(await clearing).toEqual({ kind: "not_found" });
  });
});

describe("taking turns with Reservations", () => {
  it("refuses to remove a run when a Reservation for it is being made at that moment", async () => {
    const id = await entry(rohlik, { ovenTime: "14:30" });
    let removal: ReturnType<typeof removeRun> | undefined;

    await db.transaction(async (tx) => {
      // A Reservation holds the lock of the run's day while it is made ...
      await lockBakeRuns(tx, [{ productId: rohlik, date: TODAY }]);
      removal = removeRun(db, id); // ... so the removal has to wait for it ...
      const [made] = await tx
        .insert(reservations)
        .values({
          pickupCode: "R-7777",
          status: "confirmed",
          channel: "web",
          customerName: "Jana",
          customerPhone: "+420777123456",
          pickupDate: TODAY,
          pickupTime: "15:30",
          createdAt: new Date(`${TODAY}T09:00:00+01:00`),
        })
        .returning({ id: reservations.id });
      await tx
        .insert(reservationItems)
        .values({ reservationId: made.id, productId: rohlik, quantity: 2, unitPriceMinor: 450, bakeDate: TODAY, ovenTime: "14:30" });
      await new Promise((resolve) => setTimeout(resolve, 100));
    }); // ... and sees the Reservation once it is committed.

    expect(await removal).toEqual({ kind: "invalid", errors: ["reserved"] });
    expect(await runsOf(rohlik)).toHaveLength(1);
  });
});

describe("the Counter Stock of one weekday", () => {
  const TUESDAY = 2;
  const NEXT_TUESDAY = "2026-12-08";
  const setWeekday = (counterStock: number | null, over: Partial<{ productId: number; weekday: number; ovenTime: string }> = {}) =>
    setWeekdayStock(db, { productId: rohlik, weekday: TUESDAY, ovenTime: "14:30", counterStock, ...over });
  /** The runs of Rohlík as [weekdays, Cutoff, Counter Stock], by weekdays. */
  const shape = async () =>
    (await runsOf(rohlik)).sort((a, b) => a.weekdays[0] - b.weekdays[0]).map((r) => [r.weekdays, r.cutoffHours, r.counterStock]);

  it("splits the weekday off a run of several, with the Cutoff of that run", async () => {
    await entry(rohlik, { cutoffHours: 5, counterStock: 60 });

    expect(await setWeekday(45)).toEqual({ kind: "saved" });

    expect(await shape()).toEqual([
      [[1, 3, 4, 5, 6, 7], 5, 60],
      [[2], 5, 45],
    ]);
    expect(await planRun(NEXT_TUESDAY)).toMatchObject({ counter: 45 });
    expect(await planRun("2026-12-09")).toMatchObject({ counter: 60 });
  });

  it("joins the run of the Product that already has that Cutoff and number, and the emptied entry goes", async () => {
    await entry(rohlik, { weekdays: [1, 3, 4, 5, 6, 7], counterStock: 60 });
    await entry(rohlik, { weekdays: [2], counterStock: 45 });

    expect(await setWeekday(60)).toEqual({ kind: "saved" });

    expect(await shape()).toEqual([[EVERY_DAY, 2, 60]]);
  });

  it("does not join a run with another Cutoff", async () => {
    await entry(rohlik, { weekdays: [1, 3, 4, 5, 6, 7], cutoffHours: 2, counterStock: 60 });
    await entry(rohlik, { weekdays: [2], cutoffHours: 3, counterStock: 45 });

    await setWeekday(60);

    expect(await shape()).toEqual([
      [[1, 3, 4, 5, 6, 7], 2, 60],
      [[2], 3, 60],
    ]);
  });

  it("changes the entry in place when it has only that weekday", async () => {
    const id = await entry(rohlik, { weekdays: [2], counterStock: 60 });
    await entry(rohlik, { weekdays: [1, 3], cutoffHours: 4, counterStock: 20 });

    await setWeekday(45);

    expect(await runsOf(rohlik)).toMatchObject([
      { id, weekdays: [2], cutoffHours: 2, counterStock: 45 },
      { weekdays: [1, 3], cutoffHours: 4, counterStock: 20 },
    ]);
  });

  it("changes nothing when the number is the same", async () => {
    const id = await entry(rohlik, { counterStock: 60 });

    expect(await setWeekday(60)).toEqual({ kind: "saved" });

    expect(await runsOf(rohlik)).toMatchObject([{ id, weekdays: EVERY_DAY, counterStock: 60 }]);
  });

  it("leaves the other oven times and the other Products alone", async () => {
    await entry(rohlik, { ovenTime: "06:00", counterStock: 100 });
    await entry(rohlik, { ovenTime: "14:30", counterStock: 60 });
    await entry(kolac, { ovenTime: "14:30", counterStock: 30 });

    await setWeekday(45);

    expect((await runsOf(rohlik)).map((r) => [r.ovenTime, r.weekdays.length, r.counterStock])).toEqual([
      ["06:00", 7, 100],
      ["14:30", 6, 60],
      ["14:30", 1, 45],
    ]);
    expect(await runsOf(kolac)).toMatchObject([{ weekdays: EVERY_DAY, counterStock: 30 }]);
  });

  it("keeps the own number of a day, and the numbers of a run that is past its Cutoff", async () => {
    await entry(rohlik, { cutoffHours: 2, counterStock: 60 });
    await setDayStock(db, { productId: rohlik, date: NEXT_TUESDAY, ovenTime: "14:30", counterStock: 10 });
    setNow(`${TODAY}T13:00:00+01:00`); // today's Cutoff was at 12:30

    await setWeekday(45);

    expect(await planRun(TODAY)).toMatchObject({ locked: true, counter: 60 });
    expect(await planRun(NEXT_TUESDAY)).toMatchObject({ counter: 10 });
    expect(await planRun("2026-12-15")).toMatchObject({ counter: 45 });
    expect(await planRun(TOMORROW)).toMatchObject({ counter: 60 });
  });

  it.each([
    ["below 0", -1],
    ["above the largest", 10_000],
    ["not a whole number", 2.5],
    ["a number the form could not read", null],
  ])("refuses a Counter Stock that is %s", async (_name, counterStock) => {
    await entry(rohlik, { counterStock: 60 });
    expect(await setWeekday(counterStock)).toEqual({ kind: "invalid", errors: ["counterStock"] });
    expect(await shape()).toEqual([[EVERY_DAY, 2, 60]]);
  });

  it("refuses Counter Stock for a Product that is made to order", async () => {
    await entry(rohlik, { counterStock: 0 });
    await db.update(products).set({ madeToOrder: true }).where(eq(products.id, rohlik));
    expect(await setWeekday(5)).toEqual({ kind: "invalid", errors: ["madeToOrder"] });
    expect(await setWeekday(0)).toEqual({ kind: "saved" });
  });

  it("is not found for a Product, an oven time or a weekday that has no run", async () => {
    await entry(rohlik, { weekdays: [1, 3] });
    expect(await setWeekday(45)).toEqual({ kind: "not_found" }); // no run on Tuesdays
    expect(await setWeekday(45, { weekday: 1, ovenTime: "06:00" })).toEqual({ kind: "not_found" });
    expect(await setWeekday(45, { productId: 99_999, weekday: 1 })).toEqual({ kind: "not_found" });
    expect(await setWeekday(45, { weekday: 9 })).toEqual({ kind: "not_found" });
    expect(await shape()).toEqual([[[1, 3], 2, 60]]);
  });
});
