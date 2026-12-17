/**
 * The Standard Schedule, as the owner edits it: the Bake Runs of every Product (oven time, weekdays,
 * Cutoff, Counter Stock), and the Counter Stock of one single day.
 *
 * Every change to a run first takes the Product's Bake Run locks (`lockBakeRuns`, the same ones a
 * Reservation takes) and reads afterwards, so an edit and a Reservation being made take turns.
 */

import { and, asc, eq, gte, ne, sql } from "drizzle-orm";
import { loadRunOverrides } from "@/db/availability";
import type { Database, Queryable, Tx } from "@/db/client";
import { bakeRunKeys, lockBakeRuns } from "@/db/locks";
import { MENU_ORDER } from "@/db/menu";
import { bakeRunOverrides, categories, products, reservationItems, reservations, standardSchedule } from "@/db/schema";
import { localize } from "@/i18n/localized";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { bookableDates, cutoffAt, runOfDay, runsOn } from "@/lib/availability";
import { addDays, isCalendarDate, isClockTime, isoWeekday, now, pragueDate } from "@/lib/clock";
import type { SaveResult } from "@/lib/save-result";
import { COUNTER_STOCK_MAX, CUTOFF_HOURS_MAX, FINAL_DAYS_BACK, OVERRIDE_DAYS_AHEAD } from "./fields";

/** What the run form sends: null is a number the form could not read. */
export type RunInput = { ovenTime: string; weekdays: number[]; cutoffHours: number | null; counterStock: number | null };

export type RunError = "ovenTime" | "weekdays" | "cutoffHours" | "counterStock" | "madeToOrder" | "reserved";

type Run = { ovenTime: string; weekdays: number[]; cutoffHours: number; counterStock: number };
type Slot = { ovenTime: string; weekdays: number[] };
type EntryRow = typeof standardSchedule.$inferSelect;

const isWholeNumber = (value: number | null, min: number, max: number): value is number =>
  value !== null && Number.isInteger(value) && value >= min && value <= max;

/** The wrong fields of a run, all of them, in the order of the form. */
function fieldErrors(input: RunInput, madeToOrder: boolean): RunError[] {
  const errors: RunError[] = [];
  if (!isClockTime(input.ovenTime)) errors.push("ovenTime");
  const { weekdays } = input;
  if (weekdays.length === 0 || new Set(weekdays).size !== weekdays.length || !weekdays.every((d) => isWholeNumber(d, 1, 7))) {
    errors.push("weekdays");
  }
  if (!isWholeNumber(input.cutoffHours, 1, CUTOFF_HOURS_MAX)) errors.push("cutoffHours");
  if (!isWholeNumber(input.counterStock, 0, COUNTER_STOCK_MAX)) errors.push("counterStock");
  else if (madeToOrder && input.counterStock > 0) errors.push("madeToOrder");
  return errors;
}

/** The input once `fieldErrors` found nothing wrong: numbers, weekdays in order. */
const validRun = (input: RunInput): Run => ({
  ovenTime: input.ovenTime,
  weekdays: [...input.weekdays].sort((a, b) => a - b),
  cutoffHours: input.cutoffHours!,
  counterStock: input.counterStock!,
});

/** Does the Product bake at this oven time on the weekday of this date? */
const bakesOn = (entries: Slot[], date: string, ovenTime: string) =>
  entries.some((e) => e.ovenTime === ovenTime && e.weekdays.includes(isoWeekday(date)));

/**
 * Whether the Product is made to order, read with a share lock: `updateProduct` (src/catalog/service.ts)
 * makes a Product made to order only when it has no Counter Stock, under an exclusive lock of the same
 * row, so a run with Counter Stock and the flag never both get through.
 */
const readProduct = (tx: Tx, productId: number) =>
  tx.select({ madeToOrder: products.madeToOrder }).from(products).where(eq(products.id, productId)).for("share");

/** Runs `change` in a transaction that holds the Product's Bake Run locks on every bookable date. */
function changeSchedule<R>(db: Database, productId: number, change: (tx: Tx, at: Date) => Promise<R>): Promise<R> {
  return db.transaction(async (tx) => {
    const at = now();
    await lockBakeRuns(tx, bakeRunKeys([productId], bookableDates({ now: at })));
    return change(tx, at);
  });
}

const entriesOf = (tx: Queryable, productId: number): Promise<EntryRow[]> =>
  tx.select().from(standardSchedule).where(eq(standardSchedule.productId, productId)).orderBy(asc(standardSchedule.id));

/**
 * Would the change leave a Reservation without its Bake Run? A Reservation that is not cancelled,
 * for today or later, takes from a run that the Product bakes before the change and no longer after it.
 */
async function leavesReservation(tx: Queryable, productId: number, at: Date, before: Slot[], after: Slot[]): Promise<boolean> {
  const items = await tx
    .select({ bakeDate: reservationItems.bakeDate, ovenTime: reservationItems.ovenTime })
    .from(reservationItems)
    .innerJoin(reservations, eq(reservationItems.reservationId, reservations.id))
    .where(
      and(
        eq(reservationItems.productId, productId),
        ne(reservations.status, "cancelled"),
        gte(reservationItems.bakeDate, pragueDate(at)),
      ),
    );
  return items.some((i) => bakesOn(before, i.bakeDate, i.ovenTime) && !bakesOn(after, i.bakeDate, i.ovenTime));
}

/** The fields of a run, in a fixed order. */
const runFields = ({ ovenTime, weekdays, cutoffHours, counterStock }: Run): Run => ({ ovenTime, weekdays, cutoffHours, counterStock });

/** An entry of the Standard Schedule as it will be: `id` is null for one that is not stored yet. */
type Entry = Run & { id: number | null; productId: number };

/**
 * A run that is past its Cutoff on a day is final, so a change of the schedule must not reach it:
 * for every bookable day and the `FINAL_DAYS_BACK` days before today (Staff may still record their Run Results
 * against the numbers those days were baked with), a run that the Product has before the change, whose Cutoff (with the numbers
 * of that day) has passed, and that is still there after it with a different Counter Stock or Cutoff,
 * gets the numbers it had as that day's own. A run that is gone after the change keeps nothing.
 */
async function keepFinalRuns(tx: Tx, at: Date, productId: number, before: EntryRow[], after: Entry[]): Promise<void> {
  const first = addDays(pragueDate(at), -FINAL_DAYS_BACK);
  const overrides = await loadRunOverrides(tx, first);
  const days = [...Array.from({ length: FINAL_DAYS_BACK }, (_, i) => addDays(first, i)), ...bookableDates({ now: at })];
  const final = days.flatMap((date) => {
    const later = runsOn(after, date, overrides);
    return runsOn(before, date, overrides).flatMap((was) => {
      const stays = later.find((run) => run.ovenTime === was.ovenTime);
      const changes = stays && (stays.counterStock !== was.counterStock || stays.cutoffHours !== was.cutoffHours);
      return changes && cutoffAt(date, was.ovenTime, was.cutoffHours) <= at
        ? [{ productId, bakeDate: date, ovenTime: was.ovenTime, counterStock: was.counterStock, cutoffHours: was.cutoffHours }]
        : [];
    });
  });
  if (final.length === 0) return;
  await tx
    .insert(bakeRunOverrides)
    .values(final)
    .onConflictDoUpdate({
      target: [bakeRunOverrides.productId, bakeRunOverrides.bakeDate, bakeRunOverrides.ovenTime],
      set: { counterStock: sql`excluded.counter_stock`, cutoffHours: sql`excluded.cutoff_hours` },
    });
}

/**
 * After a change, deletes the Product's own numbers (from today on) of runs that it no longer bakes,
 * so a run added again later starts from its own numbers. Past days stay: their Bake Plan must stay right.
 */
async function dropLeftovers(tx: Tx, productId: number, at: Date, entries: Slot[]): Promise<void> {
  const own = (await loadRunOverrides(tx, pragueDate(at))).filter((o) => o.productId === productId);
  for (const o of own.filter((o) => !bakesOn(entries, o.bakeDate, o.ovenTime))) {
    await tx
      .delete(bakeRunOverrides)
      .where(
        and(
          eq(bakeRunOverrides.productId, productId),
          eq(bakeRunOverrides.bakeDate, o.bakeDate),
          eq(bakeRunOverrides.ovenTime, o.ovenTime),
        ),
      );
  }
}

/**
 * The entries after `run` is saved. A Product has at most one run at an oven time on a weekday, so the
 * run takes its weekdays over from the other entries at its oven time, and an entry left with none goes.
 * `ownId` is the entry that is being edited, null for a new run.
 */
function withRun(entries: EntryRow[], productId: number, ownId: number | null, run: Run): Entry[] {
  const others = entries
    .filter((e) => e.id !== ownId)
    .map((e) => (e.ovenTime === run.ovenTime ? { ...e, weekdays: e.weekdays.filter((d) => !run.weekdays.includes(d)) } : e))
    .filter((e) => e.weekdays.length > 0);
  return [...others, { id: ownId, productId, ...run }];
}

/**
 * Turns the stored entries of a Product into `after`, unless a Reservation would lose its Bake Run. The
 * caller holds the Product's locks. Runs that are past their Cutoff keep their numbers, and the own numbers
 * of days that have no run any more are dropped.
 */
async function replaceEntries(tx: Tx, at: Date, productId: number, before: EntryRow[], after: Entry[]): Promise<SaveResult<"reserved">> {
  if (await leavesReservation(tx, productId, at, before, after)) return { kind: "invalid", errors: ["reserved"] };
  await keepFinalRuns(tx, at, productId, before, after);

  const kept = new Set(after.map((e) => e.id));
  for (const gone of before.filter((e) => !kept.has(e.id))) {
    await tx.delete(standardSchedule).where(eq(standardSchedule.id, gone.id));
  }
  for (const entry of after) {
    const run = runFields(entry);
    const stored = before.find((e) => e.id === entry.id);
    if (!stored) await tx.insert(standardSchedule).values({ productId, ...run });
    else if (JSON.stringify(runFields(stored)) !== JSON.stringify(run)) {
      await tx.update(standardSchedule).set(run).where(eq(standardSchedule.id, stored.id));
    }
  }
  await dropLeftovers(tx, productId, at, after);
  return { kind: "saved" };
}

/** Adds a run to a Product's Standard Schedule. It takes over its weekdays from other runs at the same oven time. */
export function addRun(db: Database, productId: number, input: RunInput): Promise<SaveResult<RunError>> {
  return changeSchedule(db, productId, async (tx, at) => {
    const [product] = await readProduct(tx, productId);
    if (!product) return { kind: "not_found" };
    const errors = fieldErrors(input, product.madeToOrder);
    if (errors.length > 0) return { kind: "invalid", errors };

    const before = await entriesOf(tx, productId);
    return replaceEntries(tx, at, productId, before, withRun(before, productId, null, validRun(input)));
  });
}

/** Changes a run. Like `addRun`, it takes over its weekdays from other runs at the same oven time. */
export async function updateRun(db: Database, runId: number, input: RunInput): Promise<SaveResult<RunError>> {
  const [found] = await db.select({ productId: standardSchedule.productId }).from(standardSchedule).where(eq(standardSchedule.id, runId));
  if (!found) return { kind: "not_found" };
  return changeSchedule(db, found.productId, async (tx, at) => {
    const before = await entriesOf(tx, found.productId);
    if (!before.some((e) => e.id === runId)) return { kind: "not_found" };
    const [product] = await readProduct(tx, found.productId);
    const errors = fieldErrors(input, product.madeToOrder);
    if (errors.length > 0) return { kind: "invalid", errors };

    return replaceEntries(tx, at, found.productId, before, withRun(before, found.productId, runId, validRun(input)));
  });
}

export type WeekdayStockError = "counterStock" | "madeToOrder";

/**
 * Sets the Counter Stock of one weekday of a run of the Standard Schedule: the entry that bakes at that oven
 * time on that weekday, with its Cutoff. The weekday joins another entry of the Product at that oven time that
 * has the same Cutoff and the new Counter Stock (so the schedule does not fall apart into many rows); otherwise
 * an entry that has only this weekday is changed in place, and otherwise the weekday is split off as a new
 * entry. It goes through `replaceEntries`, so a run past its Cutoff keeps its numbers and a day's own number stays.
 * Not found: the Product has no run at that oven time on that weekday.
 */
export function setWeekdayStock(
  db: Database,
  input: { productId: number; weekday: number; ovenTime: string; counterStock: number | null },
): Promise<SaveResult<WeekdayStockError>> {
  const { productId, weekday, ovenTime, counterStock } = input;
  return changeSchedule(db, productId, async (tx, at) => {
    const [product] = await readProduct(tx, productId);
    if (!product) return { kind: "not_found" };
    if (!isWholeNumber(counterStock, 0, COUNTER_STOCK_MAX)) return { kind: "invalid", errors: ["counterStock"] };
    if (product.madeToOrder && counterStock > 0) return { kind: "invalid", errors: ["madeToOrder"] };

    const before = await entriesOf(tx, productId);
    // The last of two entries for one weekday and oven time is the one the rules use.
    const own = before.findLast((e) => e.ovenTime === ovenTime && e.weekdays.includes(weekday));
    if (!own) return { kind: "not_found" };
    if (own.counterStock === counterStock) return { kind: "saved" };

    const sameNumbers = before.find(
      (e) => e.id !== own.id && e.ovenTime === ovenTime && e.cutoffHours === own.cutoffHours && e.counterStock === counterStock,
    );
    let after: Entry[];
    if (sameNumbers) {
      const joined = { ...runFields(sameNumbers), weekdays: [...sameNumbers.weekdays, weekday].sort((a, b) => a - b) };
      after = withRun(before, productId, sameNumbers.id, joined);
    } else if (own.weekdays.length === 1) {
      after = withRun(before, productId, own.id, { ...runFields(own), counterStock });
    } else {
      after = withRun(before, productId, null, { ovenTime, weekdays: [weekday], cutoffHours: own.cutoffHours, counterStock });
    }
    // Only numbers change here, never a weekday of a run that a Reservation may hold, so "reserved" cannot come.
    const saved = await replaceEntries(tx, at, productId, before, after);
    if (saved.kind === "invalid") throw new Error("A change of the Counter Stock left a Reservation without its Bake Run");
    return saved;
  });
}

/** Removes a run, unless a Reservation needs it. The days' own numbers of the run go with it. */
export async function removeRun(db: Database, runId: number): Promise<SaveResult<"reserved">> {
  const [found] = await db.select({ productId: standardSchedule.productId }).from(standardSchedule).where(eq(standardSchedule.id, runId));
  if (!found) return { kind: "not_found" };
  return changeSchedule(db, found.productId, async (tx, at) => {
    const before = await entriesOf(tx, found.productId);
    if (!before.some((e) => e.id === runId)) return { kind: "not_found" };
    return replaceEntries(tx, at, found.productId, before, before.filter((e) => e.id !== runId));
  });
}

export type ScheduleRun = { id: number; ovenTime: string; weekdays: number[]; cutoffHours: number; counterStock: number };
export type ScheduleProduct = { id: number; name: string; madeToOrder: boolean; runs: ScheduleRun[] };

const toScheduleRun = ({ id, ovenTime, weekdays, cutoffHours, counterStock }: EntryRow): ScheduleRun => ({
  id,
  ovenTime,
  weekdays,
  cutoffHours,
  counterStock,
});

/** A Product with its runs, by oven time and then id. Null when there is no such Product. */
export async function productSchedule(db: Database, productId: number, locale: Locale = DEFAULT_LOCALE): Promise<ScheduleProduct | null> {
  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) return null;
  const runs = await db
    .select()
    .from(standardSchedule)
    .where(eq(standardSchedule.productId, productId))
    .orderBy(asc(standardSchedule.ovenTime), asc(standardSchedule.id));
  return { id: product.id, name: localize(product.name, locale), madeToOrder: product.madeToOrder, runs: runs.map(toScheduleRun) };
}

/** Every Product with its runs (also a Product with none), grouped by category, in menu order. */
export async function listSchedule(
  db: Database,
  locale: Locale = DEFAULT_LOCALE,
): Promise<{ categoryId: number; category: string; products: ScheduleProduct[] }[]> {
  const rows = await db
    .select({ category: categories, product: products })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(...MENU_ORDER);
  const runs = await db.select().from(standardSchedule).orderBy(asc(standardSchedule.ovenTime), asc(standardSchedule.id));

  const list: { categoryId: number; category: string; products: ScheduleProduct[] }[] = [];
  for (const { category, product } of rows) {
    let group = list.at(-1);
    if (group?.categoryId !== category.id) {
      group = { categoryId: category.id, category: localize(category.name, locale), products: [] };
      list.push(group);
    }
    group.products.push({
      id: product.id,
      name: localize(product.name, locale),
      madeToOrder: product.madeToOrder,
      runs: runs.filter((r) => r.productId === product.id).map(toScheduleRun),
    });
  }
  return list;
}

export type DayStockError = "day" | "counterStock" | "madeToOrder";

/**
 * Sets the Counter Stock of one run on one day, at once and also after its Cutoff: it is the owner's
 * correction for that day. The day's own Cutoff, if it has one, stays. Not found: the Product has no
 * run at that oven time on that weekday.
 */
export async function setDayStock(
  db: Database,
  input: { productId: number; date: string; ovenTime: string; counterStock: number | null },
): Promise<SaveResult<DayStockError>> {
  const { productId, date, ovenTime, counterStock } = input;
  const today = pragueDate(now());
  const wrongDay = !isCalendarDate(date) || date < today || date > addDays(today, OVERRIDE_DAYS_AHEAD);

  return db.transaction(async (tx) => {
    const [product] = await readProduct(tx, productId);
    if (!product) return { kind: "not_found" };

    const errors: DayStockError[] = [];
    if (wrongDay) errors.push("day");
    if (!isWholeNumber(counterStock, 0, COUNTER_STOCK_MAX)) errors.push("counterStock");
    else if (product.madeToOrder && counterStock > 0) errors.push("madeToOrder");
    if (errors.length > 0 || counterStock === null) return { kind: "invalid", errors };

    await lockBakeRuns(tx, [{ productId, date }]);
    if (!bakesOn(await entriesOf(tx, productId), date, ovenTime)) return { kind: "not_found" };
    await tx
      .insert(bakeRunOverrides)
      .values({ productId, bakeDate: date, ovenTime, counterStock, cutoffHours: null })
      .onConflictDoUpdate({
        target: [bakeRunOverrides.productId, bakeRunOverrides.bakeDate, bakeRunOverrides.ovenTime],
        set: { counterStock },
      });
    return { kind: "saved" };
  });
}

/**
 * Takes a run's own numbers of one day (today or later) away, so the day follows the Standard Schedule
 * again. A run that is past its Cutoff is final, so it is refused with "final".
 */
export async function clearDayStock(
  db: Database,
  { productId, date, ovenTime }: { productId: number; date: string; ovenTime: string },
): Promise<SaveResult<"final">> {
  if (!isCalendarDate(date)) return { kind: "not_found" };
  const at = now();
  return db.transaction(async (tx) => {
    await lockBakeRuns(tx, [{ productId, date }]);
    const ofThatDay = and(
      eq(bakeRunOverrides.productId, productId),
      eq(bakeRunOverrides.bakeDate, date),
      eq(bakeRunOverrides.ovenTime, ovenTime),
      gte(bakeRunOverrides.bakeDate, pragueDate(at)),
    );
    const [own] = await tx.select().from(bakeRunOverrides).where(ofThatDay);
    if (!own) return { kind: "not_found" };
    const run = runsOn(await entriesOf(tx, productId), date, [own]).find((r) => r.ovenTime === ovenTime);
    if (run && cutoffAt(date, ovenTime, run.cutoffHours) <= at) return { kind: "invalid", errors: ["final"] };
    await tx.delete(bakeRunOverrides).where(ofThatDay);
    return { kind: "saved" };
  });
}

export type DayRun = {
  productId: number;
  name: string;
  ovenTime: string;
  cutoffAt: Date;
  /** The Cutoff has passed. */
  locked: boolean;
  /** The Counter Stock of the Standard Schedule. */
  standard: number;
  /** The Counter Stock of that day: the day's own, or the Standard Schedule's. */
  counterStock: number;
  /** The day has numbers of its own. */
  overridden: boolean;
};

/**
 * The Bake Runs of one day with their Counter Stock, by oven time and then menu order. Runs with
 * Counter Stock 0 are in; made-to-order Products are left out, because they have no Counter Stock.
 */
export async function dayRuns(db: Database, date: string, locale: Locale = DEFAULT_LOCALE): Promise<DayRun[]> {
  // Menu order, and in id order within a Product: the last of two rows for one oven time wins.
  const schedule = await db
    .select({
      productId: standardSchedule.productId,
      name: products.name,
      weekdays: standardSchedule.weekdays,
      ovenTime: standardSchedule.ovenTime,
      cutoffHours: standardSchedule.cutoffHours,
      counterStock: standardSchedule.counterStock,
    })
    .from(standardSchedule)
    .innerJoin(products, eq(standardSchedule.productId, products.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.madeToOrder, false))
    .orderBy(...MENU_ORDER, asc(standardSchedule.id));
  const overrides = await loadRunOverrides(db, date, date);
  const at = now();

  return runsOn(schedule, date, [])
    .map((entry) => {
      const day = runOfDay(entry, date, overrides);
      const cutoff = cutoffAt(date, day.ovenTime, day.cutoffHours);
      return {
        productId: entry.productId,
        name: localize(entry.name, locale),
        ovenTime: entry.ovenTime,
        cutoffAt: cutoff,
        locked: at >= cutoff,
        standard: entry.counterStock,
        counterStock: day.counterStock,
        overridden: day !== entry, // `runOfDay` gives the entry itself when the day has no numbers of its own
      };
    })
    .sort((a, b) => a.ovenTime.localeCompare(b.ovenTime)); // stable: runs at one time stay in menu order
}
