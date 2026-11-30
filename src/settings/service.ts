/**
 * The owner's settings: the opening hours, the share of Counter Stock that Reservations may take
 * after the Cutoff, and the limits of Reservations. Nothing is cached: every read goes to the
 * database, so a saved change is in the very next availability result.
 */

import { eq } from "drizzle-orm";
import type { Database, Queryable } from "@/db/client";
import { settings } from "@/db/schema";
import type { OpeningHours } from "@/lib/availability";
import type { Invalid, Saved } from "@/lib/save-result";
import { DEFAULT_LIMITS, type Limits } from "@/reservations/limits";
import { LIMIT_RANGES } from "./fields";

export type Settings = OpeningHours & Limits & { afterCutoffSharePercent: number };

/** What the rules use when the settings row is missing. */
export const DEFAULT_SETTINGS: Settings = {
  opensAt: "09:00",
  closesAt: "21:00",
  afterCutoffSharePercent: 50,
  ...DEFAULT_LIMITS,
};

/** The settings row, or the defaults when there is none. A database or a transaction. */
export async function loadSettings(db: Queryable): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (!row) return DEFAULT_SETTINGS;
  return {
    opensAt: row.opensAt,
    closesAt: row.closesAt,
    afterCutoffSharePercent: row.afterCutoffSharePercent,
    newCustomerTotalMinor: row.newCustomerTotalMinor,
    newCustomerPiecesPerProduct: row.newCustomerPiecesPerProduct,
    regularTotalMinor: row.regularTotalMinor,
    noShowLimit: row.noShowLimit,
    noShowDays: row.noShowDays,
    prepaidTotalMinor: row.prepaidTotalMinor,
  };
}

/** What the limits form sends: null is a field the form could not read as a number. */
export type LimitsInput = Record<keyof Limits | "afterCutoffSharePercent", number | null>;

/** The wrong fields, or "order": every field is fine but the totals are not new Customer <= Regular <= prepaid. */
export type LimitsError = keyof LimitsInput | "order";

/**
 * Saves the limits and the after-Cutoff share, or says what is wrong and saves nothing. An existing
 * settings row keeps its opening hours; a new one gets the default hours.
 */
export async function saveLimits(
  db: Database,
  input: LimitsInput,
): Promise<Saved | Invalid<LimitsError>> {
  const fields = Object.keys(LIMIT_RANGES) as (keyof LimitsInput)[];
  const errors: LimitsError[] = fields.filter((field) => {
    const value = input[field];
    const [min, max] = LIMIT_RANGES[field];
    return value === null || !Number.isInteger(value) || value < min || value > max;
  });
  const values = input as Record<keyof LimitsInput, number>; // every field passed the check above
  if (errors.length === 0 && !(values.newCustomerTotalMinor <= values.regularTotalMinor && values.regularTotalMinor <= values.prepaidTotalMinor)) {
    errors.push("order");
  }
  if (errors.length > 0) return { kind: "invalid", errors };

  await db
    .insert(settings)
    .values({ id: 1, opensAt: DEFAULT_SETTINGS.opensAt, closesAt: DEFAULT_SETTINGS.closesAt, ...values })
    .onConflictDoUpdate({ target: settings.id, set: values });
  return { kind: "saved" };
}
