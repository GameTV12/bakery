/**
 * Availability of Products for pickup, from the Bake Runs model (ADR 0001). Pure: no database and
 * no clock reads. The caller passes `now` and the data (src/db/availability.ts loads it).
 *
 * Dates are Prague calendar dates (YYYY-MM-DD) and times are Prague wall-clock "HH:mm".
 */

import { addDays, isoWeekday, pragueDate, pragueInstant } from "./clock";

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

/** An item of a Reservation that is not cancelled: it takes from one Bake Run. */
export type ReservedItem = {
  productId: number;
  bakeDate: string;
  ovenTime: string;
  quantity: number;
  reservedAt: Date;
};

export type OpeningHours = { opensAt: string; closesAt: string };

export type AvailabilityInput = OpeningHours & {
  schedule: ScheduleEntry[];
  reserved: ReservedItem[];
  /** The share of Counter Stock that Reservations may take after the Cutoff, in percent. */
  afterCutoffSharePercent: number;
  now: Date;
};

export type Pickup = { date: string; time: string };
export type CartLine = { productId: number; quantity: number };

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function toTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The pickup times of a day: from opening to 15 minutes before closing, in 15-minute steps. */
export function pickupTimes(hours: OpeningHours): string[] {
  const times: string[] = [];
  for (let m = toMinutes(hours.opensAt); m + SLOT_MINUTES <= toMinutes(hours.closesAt); m += SLOT_MINUTES) {
    times.push(toTime(m));
  }
  return times;
}

export function isPickupTime(time: string, hours: OpeningHours): boolean {
  return pickupTimes(hours).includes(time);
}

/** The days a Customer can pick up on: today in Prague and the 13 days after it. */
export function bookableDates(input: Pick<AvailabilityInput, "now">): string[] {
  const today = pragueDate(input.now);
  return Array.from({ length: BOOKABLE_DAYS }, (_, i) => addDays(today, i));
}

/** A valid slot on one of the next 14 Prague dates that is not in the past. */
export function isBookable(input: AvailabilityInput, pickup: Pickup): boolean {
  return (
    bookableDates(input).includes(pickup.date) &&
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
  const entries = input.schedule.filter((e) => e.productId === productId);
  const run = servingRun(entries, pickup.date, pickup.time);
  if (!run) return null;

  const cutoff = cutoffAt(pickup.date, run.ovenTime, run.cutoffHours);
  let reservedBeforeCutoff = 0;
  let reservedAfterCutoff = 0;
  for (const item of input.reserved) {
    if (item.productId !== productId || item.bakeDate !== pickup.date || item.ovenTime !== run.ovenTime) continue;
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
  const times = pickupTimes(input);
  for (const date of bookableDates(input)) {
    if (date < floorDate) continue;
    for (const time of times) {
      // Only the floor's own day needs the instant check: every later day is after it.
      if (date === floorDate && pragueInstant(date, time) < floor) continue;
      if (linesFit(input, lines, { date, time })) return { date, time };
    }
  }
  return null;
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
