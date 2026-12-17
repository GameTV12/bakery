/**
 * The Bake Plan of a day: what each Bake Run bakes, which runs are final, and what changed since a
 * Staff member's last visit. The numbers are in `plan.ts`; this loads the data. Visits are in `visits.ts`.
 *
 * It has its own queries and does not use `loadAvailabilityInput`: that one leaves out cancelled
 * items (the plan needs them for the late-cancellation rule) and days before today (the plan of a
 * past day must still be readable).
 */

import { and, asc, eq, gte, lte } from "drizzle-orm";
import { loadRunOverrides } from "@/db/availability";
import type { Database } from "@/db/client";
import { MENU_ORDER } from "@/db/menu";
import { categories, products, reservationItems, reservations, standardSchedule } from "@/db/schema";
import { localize } from "@/i18n/localized";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import type { RunOverride } from "@/lib/availability";
import { now } from "@/lib/clock";
import { type DayPlan, type PlanChanges, type PlanItem, type PlanRun, planDay } from "./plan";

export type BakePlanRun = PlanRun & { name: string };

export type BakePlanView = {
  /** The Prague calendar date of the plan. */
  date: string;
  runs: BakePlanRun[];
  /** Null on a Staff member's first visit of this day (and when no one is asked, as in the print view). */
  changes: PlanChanges | null;
};

type Options = { locale?: Locale; since?: Date | null };

/**
 * The plan of a day as of now. It writes nothing; `since` (a Staff member's previous visit, see
 * `visits.ts`) asks for the changes since that instant.
 */
export async function bakePlan(db: Database, date: string, options: Options = {}): Promise<BakePlanView> {
  const [plan] = await bakePlans(db, [date], options);
  return plan;
}

/**
 * The plans of several days as of now, in the order of `dates`, with the same numbers `bakePlan` gives each day.
 * The schedule, the items and the days' own numbers are loaded once for the whole span from the first to the
 * last date, however many days there are (3 queries, not 3 per day).
 */
export async function bakePlans(db: Database, dates: string[], { locale = DEFAULT_LOCALE, since = null }: Options = {}): Promise<BakePlanView[]> {
  if (dates.length === 0) return [];
  // ISO dates sort as text.
  const from = dates.reduce((a, b) => (b < a ? b : a));
  const to = dates.reduce((a, b) => (b > a ? b : a));

  // Menu order, so that runs at the same oven time come out in the order of the menu. Rows of one
  // Product and oven time come in id order: the last wins.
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
    .orderBy(...MENU_ORDER, asc(standardSchedule.id));

  const rows = await db
    .select({
      reservationId: reservationItems.reservationId,
      productId: reservationItems.productId,
      bakeDate: reservationItems.bakeDate,
      ovenTime: reservationItems.ovenTime,
      quantity: reservationItems.quantity,
      reservedAt: reservations.createdAt,
      status: reservations.status,
      cancelledAt: reservations.cancelledAt,
    })
    .from(reservationItems)
    .innerJoin(reservations, eq(reservationItems.reservationId, reservations.id))
    .where(and(gte(reservationItems.bakeDate, from), lte(reservationItems.bakeDate, to)));

  const itemsOf = new Map<string, PlanItem[]>();
  for (const r of rows) {
    const item: PlanItem = {
      reservationId: r.reservationId,
      productId: r.productId,
      ovenTime: r.ovenTime,
      quantity: r.quantity,
      reservedAt: r.reservedAt,
      // A cancelled Reservation without a time counts as cancelled when it was made.
      cancelledAt: r.status === "cancelled" ? (r.cancelledAt ?? r.reservedAt) : null,
    };
    const day = itemsOf.get(r.bakeDate);
    if (day) day.push(item);
    else itemsOf.set(r.bakeDate, [item]);
  }

  const overridesOf = new Map<string, RunOverride[]>();
  for (const o of await loadRunOverrides(db, from, to)) {
    const day = overridesOf.get(o.bakeDate);
    if (day) day.push(o);
    else overridesOf.set(o.bakeDate, [o]);
  }
  const names = new Map(schedule.map((e) => [e.productId, localize(e.name, locale)]));
  const at = now();
  return dates.map((date) => {
    const plan: DayPlan = planDay({
      date,
      now: at,
      schedule,
      overrides: overridesOf.get(date) ?? [],
      items: itemsOf.get(date) ?? [],
      since,
    });
    return {
      date,
      runs: plan.runs.map((run) => ({ ...run, name: names.get(run.productId) ?? "" })),
      changes: plan.changes,
    };
  });
}
