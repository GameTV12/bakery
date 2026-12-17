/**
 * Availability of Products for pickup, from the Bake Runs model (ADR 0001). Pure: no database and
 * no clock reads. The caller passes `now` and the data (src/db/availability.ts loads it).
 *
 * Dates are Prague calendar dates (YYYY-MM-DD) and times are Prague wall-clock "HH:mm".
 */

import { addDays, isoWeekday, minutesOf, pragueDate, pragueInstant } from "./clock";

/** How many days a Customer can reserve ahead: today and the 13 days after it. */
export const BOOKABLE_DAYS = 14;
const SLOT_MINUTES = 15;
const HOUR = 3_600_000;

/** One row of the Standard Schedule. */
export type ScheduleEntry = {
  productId: number;
  /** ISO weekdays: 1 = Monday ... 7 = Sunday. */
  weekdays: number[];
  ovenTime: string;
  /** The Cutoff is this many elapsed hours before the oven time. */
  cutoffHours: number;
  counterStock: number;
};

/**
 * The numbers of one Bake Run on one day when they differ from the Standard Schedule: a Counter Stock the
 * owner set for that day, or the numbers a run was fixed with when its entry changed after the Cutoff.
 */
export type RunOverride = {
  productId: number;
  bakeDate: string;
  ovenTime: string;
  counterStock: number;
  /** Null: the Standard Schedule's Cutoff. */
  cutoffHours: number | null;
};

/** An item of a Reservation that is not cancelled: it takes from one Bake Run. */
export type ReservedItem = {
  productId: number;
  bakeDate: string;
  ovenTime: string;
  quantity: number;
  reservedAt: Date;
};

export type OpeningHours = { opensAt: string; closesAt: string };

/**
 * What the availability rules read. `schedule`, `reserved` and `overrides` are treated as immutable: the rules index
 * each array once and keep the index by the array itself, so a caller that changes one in place sees stale answers.
 * Make a new array instead.
 */
export type AvailabilityInput = OpeningHours & {
  schedule: ScheduleEntry[];
  reserved: ReservedItem[];
  /** The days' own numbers, from today on. */
  overrides: RunOverride[];
  /** The share of Counter Stock that Reservations may take after the Cutoff, in percent. */
  afterCutoffSharePercent: number;
  now: Date;
};

export type Pickup = { date: string; time: string };
export type CartLine = { productId: number; quantity: number };

function toTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The pickup times of each opening hours, by "opensAt|closesAt": a handful of entries at most. */
const pickupTimesMemo = new Map<string, readonly string[]>();

function cachedPickupTimes(hours: OpeningHours): readonly string[] {
  const key = `${hours.opensAt}|${hours.closesAt}`;
  let times = pickupTimesMemo.get(key);
  if (!times) {
    const built: string[] = [];
    for (let m = minutesOf(hours.opensAt); m + SLOT_MINUTES <= minutesOf(hours.closesAt); m += SLOT_MINUTES) {
      built.push(toTime(m));
    }
    times = Object.freeze(built);
    if (pickupTimesMemo.size >= 20) pickupTimesMemo.clear();
    pickupTimesMemo.set(key, times);
  }
  return times;
}

/** The pickup times of a day: from opening to 15 minutes before closing, in 15-minute steps. */
export function pickupTimes(hours: OpeningHours): string[] {
  return [...cachedPickupTimes(hours)];
}

export function isPickupTime(time: string, hours: OpeningHours): boolean {
  return cachedPickupTimes(hours).includes(time);
}

/** The days a Customer can pick up on: today in Prague and the 13 days after it. */
export function bookableDates(input: Pick<AvailabilityInput, "now">): string[] {
  return [...cachedBookable(todayOf(input.now)).list];
}

/** The bookable days from one Prague "today", in order and as a Set; a few entries at most. */
const bookableMemo = new Map<string, { list: readonly string[]; set: ReadonlySet<string> }>();

/** The Prague date of the last `now` asked about: every check of one request asks about the same instant. */
let lastNow: { at: number; date: string } | undefined;
function todayOf(now: Date): string {
  const at = now.getTime();
  if (lastNow?.at !== at) lastNow = { at, date: pragueDate(now) };
  return lastNow.date;
}

function cachedBookable(today: string) {
  let known = bookableMemo.get(today);
  if (!known) {
    const list = Object.freeze(Array.from({ length: BOOKABLE_DAYS }, (_, i) => addDays(today, i)));
    known = { list, set: new Set(list) };
    if (bookableMemo.size >= 20) bookableMemo.clear();
    bookableMemo.set(today, known);
  }
  return known;
}

/** A valid slot on one of the next 14 Prague dates that is not in the past. */
export function isBookable(input: AvailabilityInput, pickup: Pickup): boolean {
  return (
    cachedBookable(todayOf(input.now)).set.has(pickup.date) &&
    isPickupTime(pickup.time, input) &&
    pragueInstant(pickup.date, pickup.time) >= input.now
  );
}

/**
 * The run a Reservation for this pickup takes from: on the pickup date only, the latest entry of
 * that weekday whose oven time is at or before the pickup time. Nothing carries over from the day before.
 */
export function servingRun<T extends { weekdays: number[]; ovenTime: string }>(
  entries: T[],
  date: string,
  time: string,
): T | undefined {
  const weekday = isoWeekday(date);
  let latest: T | undefined;
  for (const entry of entries) {
    if (!entry.weekdays.includes(weekday) || entry.ovenTime > time) continue;
    if (!latest || entry.ovenTime >= latest.ovenTime) latest = entry;
  }
  return latest;
}

const runKey = (productId: number, bakeDate: string, ovenTime: string) => `${productId}|${bakeDate}|${ovenTime}`;

/** An index of an array, kept by the array itself (see `AvailabilityInput`: the arrays are immutable). */
function indexOf<A extends object, I>(cache: WeakMap<A, I>, source: A, build: (source: A) => I): I {
  let index = cache.get(source);
  if (!index) {
    index = build(source);
    cache.set(source, index);
  }
  return index;
}

/** The first override row of each run wins, as `find` would pick it. */
const overrideIndexes = new WeakMap<RunOverride[], Map<string, RunOverride>>();
function overrideIndex(overrides: RunOverride[]): Map<string, RunOverride> {
  return indexOf(overrideIndexes, overrides, (rows) => {
    const index = new Map<string, RunOverride>();
    for (const o of rows) {
      const key = runKey(o.productId, o.bakeDate, o.ovenTime);
      if (!index.has(key)) index.set(key, o);
    }
    return index;
  });
}

/** The entries of each Product, in the order of the schedule. */
const entryIndexes = new WeakMap<ScheduleEntry[], Map<number, ScheduleEntry[]>>();
function entriesByProduct<T extends ScheduleEntry>(schedule: T[]): Map<number, T[]> {
  const index = indexOf(entryIndexes, schedule, (rows) => {
    const byProduct = new Map<number, ScheduleEntry[]>();
    for (const e of rows) {
      const group = byProduct.get(e.productId);
      if (group) group.push(e);
      else byProduct.set(e.productId, [e]);
    }
    return byProduct;
  });
  // The groups hold the very entries of `schedule`, so they are `T`s.
  return index as Map<number, T[]>;
}

/** The reserved items of each run, by "productId|bakeDate|ovenTime". */
const reservedIndexes = new WeakMap<ReservedItem[], Map<string, ReservedItem[]>>();
function reservedIndex(reserved: ReservedItem[]): Map<string, ReservedItem[]> {
  return indexOf(reservedIndexes, reserved, (rows) => {
    const index = new Map<string, ReservedItem[]>();
    for (const item of rows) {
      const key = runKey(item.productId, item.bakeDate, item.ovenTime);
      const group = index.get(key);
      if (group) group.push(item);
      else index.set(key, [item]);
    }
    return index;
  });
}

/** The entry with the numbers of that day: its own Counter Stock and Cutoff when the day has them, otherwise the entry itself. */
export function runOfDay<T extends ScheduleEntry>(entry: T, date: string, overrides: RunOverride[]): T {
  const own = overrideIndex(overrides).get(runKey(entry.productId, date, entry.ovenTime));
  if (!own) return entry;
  return { ...entry, counterStock: own.counterStock, cutoffHours: own.cutoffHours ?? entry.cutoffHours };
}

/**
 * The Bake Runs of a day, in the order of `schedule`: one per Product and oven time (the entry
 * `servingRun` picks for a pickup at that oven time, so the last row wins), with that day's own
 * numbers. The Bake Plan uses it; the availability rules pick the same run for a pickup with
 * `servingRun` and give it the day's numbers with `runOfDay`, so the two cannot disagree.
 */
export function runsOn<T extends ScheduleEntry>(schedule: T[], date: string, overrides: RunOverride[]): T[] {
  const byProduct = entriesByProduct(schedule);
  return schedule
    .filter((e) => servingRun(byProduct.get(e.productId)!, date, e.ovenTime) === e)
    .map((e) => runOfDay(e, date, overrides));
}

/** The state of the Bake Run that serves a pickup, as seen at `input.now`. */
export type RunState = {
  productId: number;
  bakeDate: string;
  ovenTime: string;
  /** The oven instant minus the Cutoff hours. */
  cutoffAt: Date;
  counterStock: number;
  reservedBeforeCutoff: number;
  reservedAfterCutoff: number;
  /** What a Reservation made now can take: null = no limit (before the Cutoff, it adds on top). */
  available: number | null;
};

/** The Cutoff of a run: its oven instant on a Prague date minus the Cutoff hours. */
export function cutoffAt(date: string, ovenTime: string, cutoffHours: number): Date {
  return new Date(pragueInstant(date, ovenTime).getTime() - cutoffHours * HOUR);
}

/** The Bake Run that serves this pickup for a Product, or null when it has none. */
export function runFor(input: AvailabilityInput, productId: number, pickup: Pickup): RunState | null {
  const serving = servingRun(entriesByProduct(input.schedule).get(productId) ?? [], pickup.date, pickup.time);
  if (!serving) return null;
  const run = runOfDay(serving, pickup.date, input.overrides);

  const cutoff = cutoffAt(pickup.date, run.ovenTime, run.cutoffHours);
  let reservedBeforeCutoff = 0;
  let reservedAfterCutoff = 0;
  for (const item of reservedIndex(input.reserved).get(runKey(productId, pickup.date, run.ovenTime)) ?? []) {
    // The Cutoff moment itself counts as after.
    if (item.reservedAt < cutoff) reservedBeforeCutoff += item.quantity;
    else reservedAfterCutoff += item.quantity;
  }

  const afterCutoffAllowance = Math.floor((run.counterStock * input.afterCutoffSharePercent) / 100);
  return {
    productId,
    bakeDate: pickup.date,
    ovenTime: run.ovenTime,
    cutoffAt: cutoff,
    counterStock: run.counterStock,
    reservedBeforeCutoff,
    reservedAfterCutoff,
    available: input.now < cutoff ? null : Math.max(0, afterCutoffAllowance - reservedAfterCutoff),
  };
}

function lineFits(run: RunState | null, line: CartLine): boolean {
  return run !== null && (run.available === null || line.quantity <= run.available);
}

/** Does every line fit into the run that serves this pickup? */
function linesFit(input: AvailabilityInput, lines: CartLine[], pickup: Pickup): boolean {
  return lines.every((line) => lineFits(runFor(input, line.productId, pickup), line));
}

/**
 * The first bookable slot, at or after `from` (and never before now), where every line can be
 * reserved: its run exists and has room for the quantity. Null when there is none in the next 14 days.
 * It serves the menu (one line of 1 piece), the cart's default, and the offer after a pickup that
 * does not work (`from` = that pickup).
 */
export function earliestPickup(input: AvailabilityInput, lines: CartLine[], from?: Pickup): Pickup | null {
  const fromInstant = from ? pragueInstant(from.date, from.time) : undefined;
  const floor = fromInstant && fromInstant > input.now ? fromInstant : input.now;
  const floorDate = pragueDate(floor);
  const times = cachedPickupTimes(input);
  for (const date of cachedBookable(todayOf(input.now)).list) {
    if (date < floorDate) continue;
    for (const time of times) {
      // Only the floor's own day needs the instant check: every later day is after it.
      if (date === floorDate && pragueInstant(date, time) < floor) continue;
      if (linesFit(input, lines, { date, time })) return { date, time };
    }
  }
  return null;
}

/** Is this pickup bookable and does every line fit into the run that serves it? */
export function fitsAt(input: AvailabilityInput, lines: CartLine[], pickup: Pickup): boolean {
  return isBookable(input, pickup) && linesFit(input, lines, pickup);
}

/** Does the day have a time at which every line can be reserved? Stops at the first one. */
export function hasFittingTime(input: AvailabilityInput, lines: CartLine[], date: string): boolean {
  return cachedPickupTimes(input).some((time) => fitsAt(input, lines, { date, time }));
}

/**
 * The times of one day at which every line can be reserved: the slot is bookable and each line's run has room for
 * its quantity. Without lines every bookable time of the day. Empty for a day that cannot be booked. Phone entry
 * uses it to mark the times that do not fit.
 */
export function fittingTimes(input: AvailabilityInput, lines: CartLine[], date: string): string[] {
  return cachedPickupTimes(input).filter((time) => fitsAt(input, lines, { date, time }));
}

export type LinePlan = {
  productId: number;
  quantity: number;
  /** When this line alone could be picked up. */
  earliest: Pickup | null;
  /** The run serving the line at the cart's pickup. */
  run: RunState | null;
  /** Does the line fit at the cart's pickup? */
  ok: boolean;
  /** When it does not fit: the earliest pickup from the cart's pickup on. */
  next: Pickup | null;
};

export type CartPlan = {
  /** The earliest pickup for the whole cart. */
  earliest: Pickup | null;
  /** The Product whose own earliest time is the latest (the one that sets the cart's time), or null when all lines are equal. */
  setBy: number | null;
  /** The chosen pickup when it is bookable, otherwise the earliest. */
  pickup: Pickup | null;
  lines: LinePlan[];
  /** When the lines' earliest days differ: the lines on the latest day, and the others. */
  split: { sooner: CartLine[]; later: CartLine[] } | null;
};

/** Two pickups at the same date and time; two nulls count as the same. */
const samePickup = (a: Pickup | null, b: Pickup | null) => (a === null || b === null ? a === b : a.date === b.date && a.time === b.time);
/** "YYYY-MM-DD HH:mm": sorts in time order. */
const pickupKey = (p: Pickup) => `${p.date} ${p.time}`;

export function planCart(input: AvailabilityInput, lines: CartLine[], chosen?: Pickup | null): CartPlan {
  const earliest = earliestPickup(input, lines);
  const own = lines.map((line) => earliestPickup(input, [line]));

  // A line that can never be reserved counts as the latest. Ties go to the first line.
  let setBy: number | null = null;
  if (own.some((p) => !samePickup(p, own[0]))) {
    let latest = 0;
    for (let i = 1; i < own.length; i++) {
      const a = own[i];
      const b = own[latest];
      if (b !== null && (a === null || pickupKey(a) > pickupKey(b))) latest = i;
    }
    setBy = lines[latest].productId;
  }

  const pickup = chosen && isBookable(input, chosen) ? chosen : earliest;

  const linePlans = lines.map((line, i): LinePlan => {
    const run = pickup ? runFor(input, line.productId, pickup) : null;
    const ok = lineFits(run, line);
    return {
      productId: line.productId,
      quantity: line.quantity,
      earliest: own[i],
      run,
      ok,
      next: ok ? null : earliestPickup(input, [line], pickup ?? undefined),
    };
  });

  let split: CartPlan["split"] = null;
  if (own.length > 1 && own.every((p) => p !== null)) {
    const dates = own.map((p) => p!.date);
    const latestDate = dates.reduce((a, b) => (a > b ? a : b));
    if (dates.some((d) => d !== latestDate)) {
      split = {
        sooner: lines.filter((_, i) => dates[i] !== latestDate),
        later: lines.filter((_, i) => dates[i] === latestDate),
      };
    }
  }

  return { earliest, setBy, pickup, lines: linePlans, split };
}
