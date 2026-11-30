/**
 * The Bake Plan of a day: what each Bake Run bakes, which runs are final, and what changed since a
 * Staff member's last visit. The numbers are in `plan.ts`; this loads the data. Visits are in `visits.ts`.
 *
 * It has its own queries and does not use `loadAvailabilityInput`: that one leaves out cancelled
 * items (the plan needs them for the late-cancellation rule) and days before today (the plan of a
 * past day must still be readable).
 */

import { asc, eq } from "drizzle-orm";
import { loadRunOverrides } from "@/db/availability";
import type { Database } from "@/db/client";
import { MENU_ORDER } from "@/db/menu";
import { categories, products, reservationItems, reservations, standardSchedule } from "@/db/schema";
import { localize } from "@/i18n/localized";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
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
export async function bakePlan(db: Database, date: string, { locale = DEFAULT_LOCALE, since = null }: Options = {}): Promise<BakePlanView> {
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
      ovenTime: reservationItems.ovenTime,
      quantity: reservationItems.quantity,
      reservedAt: reservations.createdAt,
      status: reservations.status,
      cancelledAt: reservations.cancelledAt,
    })
    .from(reservationItems)
    .innerJoin(reservations, eq(reservationItems.reservationId, reservations.id))
    .where(eq(reservationItems.bakeDate, date));

  const items: PlanItem[] = rows.map((r) => ({
    reservationId: r.reservationId,
    productId: r.productId,
    ovenTime: r.ovenTime,
    quantity: r.quantity,
    reservedAt: r.reservedAt,
    // A cancelled Reservation without a time counts as cancelled when it was made.
    cancelledAt: r.status === "cancelled" ? (r.cancelledAt ?? r.reservedAt) : null,
  }));

  const overrides = await loadRunOverrides(db, date, date);
  const names = new Map(schedule.map((e) => [e.productId, localize(e.name, locale)]));
  const plan: DayPlan = planDay({ date, now: now(), schedule, overrides, items, since });
  return {
    date,
    runs: plan.runs.map((run) => ({ ...run, name: names.get(run.productId) ?? "" })),
    changes: plan.changes,
  };
}
