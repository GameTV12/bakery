import { and, asc, eq, gte, ne } from "drizzle-orm";
import type { AvailabilityInput } from "@/lib/availability";
import { pragueDate } from "@/lib/clock";
import type { Database } from "./client";
import { reservationItems, reservations, settings, standardSchedule } from "./schema";

/** What the availability rules use when the settings row is missing. */
export const DEFAULT_SETTINGS = { opensAt: "09:00", closesAt: "21:00", afterCutoffSharePercent: 50 };

/** A database or a transaction: ticket 06 loads this inside the transaction that creates a Reservation. */
type Queryable = Pick<Database, "select">;

/**
 * Everything the availability module needs, as of the instant `at`: the Standard Schedule, the
 * settings, and the items of Reservations that are not cancelled and bake today or later (earlier
 * days can no longer be reserved, so they are not needed).
 */
export async function loadAvailabilityInput(db: Queryable, at: Date): Promise<AvailabilityInput> {
  // In id order, so that the last of two rows for the same Product and oven time wins, as in `servingRun` and the Bake Plan.
  const schedule = await db.select().from(standardSchedule).orderBy(asc(standardSchedule.id));
  const [settingsRow] = await db.select().from(settings).where(eq(settings.id, 1));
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
    .where(and(ne(reservations.status, "cancelled"), gte(reservationItems.bakeDate, pragueDate(at))));

  const { opensAt, closesAt, afterCutoffSharePercent } = settingsRow ?? DEFAULT_SETTINGS;
  return {
    schedule: schedule.map(({ productId, weekdays, ovenTime, cutoffHours, counterStock }) => ({
      productId,
      weekdays,
      ovenTime,
      cutoffHours,
      counterStock,
    })),
    reserved: items,
    opensAt,
    closesAt,
    afterCutoffSharePercent,
    now: at,
  };
}

/** Closing time ("HH:mm") from the settings, or the default when there is no settings row. */
export async function loadClosesAt(db: Queryable): Promise<string> {
  const [row] = await db.select({ closesAt: settings.closesAt }).from(settings).where(eq(settings.id, 1));
  return row?.closesAt ?? DEFAULT_SETTINGS.closesAt;
}
