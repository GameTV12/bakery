/**
 * When a Staff member last opened the Bake Plan of a day, for "new since your last visit". A visit
 * is recorded by a Server Action after the page has loaded (see `actions.ts`), never while rendering.
 */

import { and, eq, lt } from "drizzle-orm";
import type { Database } from "@/db/client";
import { bakePlanVisits } from "@/db/schema";

/** The Staff member's last recorded visit of the plan of this day, or null when there is none. */
export async function lastPlanVisit(db: Database, staffId: string, date: string): Promise<Date | null> {
  const [row] = await db
    .select({ visitedAt: bakePlanVisits.visitedAt })
    .from(bakePlanVisits)
    .where(and(eq(bakePlanVisits.userId, staffId), eq(bakePlanVisits.planDate, date)));
  return row?.visitedAt ?? null;
}

/**
 * Records a visit at `at`: the instant before the page read its data, so a Reservation made while the
 * page loaded shows as new next time. A stored visit never moves backwards, so a slow older tab or a
 * repeated call changes nothing.
 */
export async function recordPlanVisit(db: Database, staffId: string, date: string, at: Date): Promise<void> {
  await db
    .insert(bakePlanVisits)
    .values({ userId: staffId, planDate: date, visitedAt: at })
    .onConflictDoUpdate({
      target: [bakePlanVisits.userId, bakePlanVisits.planDate],
      set: { visitedAt: at },
      setWhere: lt(bakePlanVisits.visitedAt, at),
    });
}
