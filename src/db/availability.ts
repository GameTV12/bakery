import { and, asc, eq, gte, lte, ne } from "drizzle-orm";
import type { AvailabilityInput, RunOverride } from "@/lib/availability";
import { pragueDate } from "@/lib/clock";
import { loadSettings } from "@/settings/service";
import type { Queryable } from "./client";
import { bakeRunOverrides, reservationItems, reservations, standardSchedule } from "./schema";

/** The days' own numbers of Bake Runs on `from` and later days, or only up to `to`. */
export function loadRunOverrides(db: Queryable, from: string, to?: string): Promise<RunOverride[]> {
  return db
    .select()
    .from(bakeRunOverrides)
    .where(and(gte(bakeRunOverrides.bakeDate, from), to ? lte(bakeRunOverrides.bakeDate, to) : undefined));
}

/**
 * Everything the availability module needs, as of the instant `at`: the Standard Schedule, the days'
 * own numbers from today on, the settings, and the items of Reservations that are not cancelled and
 * bake today or later (earlier days can no longer be reserved, so they are not needed).
 */
export async function loadAvailabilityInput(db: Queryable, at: Date): Promise<AvailabilityInput> {
  // In id order, so that the last of two rows for the same Product and oven time wins, as in `servingRun` and the Bake Plan.
  const schedule = await db.select().from(standardSchedule).orderBy(asc(standardSchedule.id));
  const items = await db
    .select({
      productId: reservationItems.productId,
      bakeDate: reservationItems.bakeDate,
      ovenTime: reservationItems.ovenTime,
      quantity: reservationItems.quantity,
      reservedAt: reservations.createdAt,
    })
    .from(reservationItems)
    .innerJoin(reservations, eq(reservationItems.reservationId, reservations.id))
    .where(
      and(
        ne(reservations.status, "cancelled"),
        gte(reservationItems.bakeDate, pragueDate(at)),
        // A Reservation bakes on its pickup date (ADR 0001): the same rows, and the planner may use either index.
        gte(reservations.pickupDate, pragueDate(at)),
      ),
    );

  const overrides = await loadRunOverrides(db, pragueDate(at));
  const { opensAt, closesAt, afterCutoffSharePercent } = await loadSettings(db);
  return {
    schedule: schedule.map(({ productId, weekdays, ovenTime, cutoffHours, counterStock }) => ({
      productId,
      weekdays,
      ovenTime,
      cutoffHours,
      counterStock,
    })),
    reserved: items,
    overrides,
    opensAt,
    closesAt,
    afterCutoffSharePercent,
    now: at,
  };
}

/** Closing time ("HH:mm") from the settings, or the default when there is no settings row. */
export async function loadClosesAt(db: Queryable): Promise<string> {
  return (await loadSettings(db)).closesAt;
}
