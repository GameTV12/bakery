/**
 * The numbers of a day's Bake Plan, from the Bake Runs model (ADR 0001). Pure: no database and no
 * clock reads; the caller passes `now` and the data (service.ts loads it).
 *
 * Dates are Prague calendar dates (YYYY-MM-DD) and times are Prague wall-clock "HH:mm".
 */

import { cutoffAt, type RunOverride, runsOn, type ScheduleEntry } from "@/lib/availability";

/** An item of a Reservation of any status that bakes on the plan's day. */
export type PlanItem = {
  reservationId: number;
  productId: number;
  ovenTime: string;
  quantity: number;
  /** When the Reservation was made. */
  reservedAt: Date;
  /** When the Reservation was cancelled; null when it is not cancelled. */
  cancelledAt: Date | null;
};

export type PlanRun = {
  productId: number;
  ovenTime: string;
  cutoffAt: Date;
  /** Final: the Cutoff has passed. */
  locked: boolean;
  /** What the oven bakes: Counter Stock plus the pieces reserved (and kept) before the Cutoff. */
  total: number;
  /** For walk-ins and delivery platforms: the total minus what is reserved. */
  counter: number;
  /** Pieces of Reservations that are not cancelled. */
  reserved: number;
  /** Pieces reserved since the Staff member's previous visit (0 on a first visit). */
  newPieces: number;
};

export type PlanChanges = {
  /** The Staff member's previous visit. */
  since: Date;
  newReservations: number;
  /** Reservations the Staff member had already seen that were cancelled since. */
  cancelledReservations: number;
};

export type DayPlan = { runs: PlanRun[]; changes: PlanChanges | null };

/**
 * The runs of a day, sorted by oven time (equal times keep the order of `schedule`), with their
 * numbers. `overrides` are the days' own numbers (Counter Stock, Cutoff). `items` are the reservation
 * items with this bake date, cancelled ones included. `since` is the Staff member's previous visit, or null on a first visit.
 */
export function planDay(input: {
  date: string;
  now: Date;
  schedule: ScheduleEntry[];
  overrides: RunOverride[];
  items: PlanItem[];
  since: Date | null;
}): DayPlan {
  const { date, now, schedule, overrides, items, since } = input;

  // The same runs, with the same numbers, as the availability rules see.
  const entries = runsOn(schedule, date, overrides);
  // Array.sort is stable, so equal oven times keep the menu order the caller passed.
  entries.sort((a, b) => a.ovenTime.localeCompare(b.ovenTime));

  // The items of each run, in their order (a run is a Product and an oven time).
  const itemsOfRun = new Map<string, PlanItem[]>();
  for (const item of items) {
    const key = `${item.productId}|${item.ovenTime}`;
    const own = itemsOfRun.get(key);
    if (own) own.push(item);
    else itemsOfRun.set(key, [item]);
  }

  const newIds = new Set<number>();
  const cancelledIds = new Set<number>();
  const runs: PlanRun[] = [];

  for (const entry of entries) {
    const cutoff = cutoffAt(date, entry.ovenTime, entry.cutoffHours);
    let inTotal = 0;
    let reserved = 0;
    let newPieces = 0;

    for (const item of itemsOfRun.get(`${entry.productId}|${entry.ovenTime}`) ?? []) {
      // After the Cutoff the run is fixed: a Reservation made later takes from the counter, and one
      // cancelled later does not shrink the run (its pieces go back to the counter). The Cutoff
      // moment itself counts as after.
      if (item.reservedAt < cutoff && (item.cancelledAt === null || item.cancelledAt >= cutoff)) {
        inTotal += item.quantity;
      }
      if (item.cancelledAt === null) reserved += item.quantity;

      if (!since) continue;
      if (item.reservedAt > since && item.cancelledAt === null) {
        newPieces += item.quantity;
        newIds.add(item.reservationId);
      } else if (item.reservedAt <= since && item.cancelledAt !== null && item.cancelledAt > since) {
        cancelledIds.add(item.reservationId);
      }
    }

    // Only after the schedule was edited can more be reserved than the run holds.
    const total = Math.max(entry.counterStock + inTotal, reserved);
    if (total === 0) continue; // e.g. a cake nobody reserved
    runs.push({
      productId: entry.productId,
      ovenTime: entry.ovenTime,
      cutoffAt: cutoff,
      locked: now >= cutoff,
      total,
      counter: total - reserved,
      reserved,
      newPieces,
    });
  }

  return {
    runs,
    changes: since ? { since, newReservations: newIds.size, cancelledReservations: cancelledIds.size } : null,
  };
}
