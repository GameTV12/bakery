/**
 * The reads of the counter: finding the Customer's Reservation (search) and showing one (the pickup
 * view). Handing over is `pickUpReservation` in `service.ts`.
 */

import { and, asc, eq, gte, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { reservations } from "@/db/schema";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { now, pragueDate } from "@/lib/clock";
import { normalizePhone } from "@/lib/phone";
import { parsePickupCode } from "./code-text";
import { type DeskReservation, loadDeskReservations } from "./desk";
import { SEARCH_MAX } from "./fields";
import { OPEN_STATUSES } from "./status";

/** Lower case without accents, so that "novak" finds "Novák" whatever the database locale. */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const cut = (query: string) => query.trim().slice(0, SEARCH_MAX).trim();

/**
 * Is the query a Pickup Code or a phone number? Those name one Reservation, so a single match may be
 * opened at once. A name does not: "jan" with one match must not drop Staff onto someone's "Vydáno".
 */
export function isExactQuery(query: string): boolean {
  const text = cut(query);
  return parsePickupCode(text) !== null || normalizePhone(text) !== null;
}

/**
 * The open Reservations that match what Staff typed or scanned, sorted by pickup date, time and id.
 * A Reservation matches by its Pickup Code ("R-4821", "r-4821", "R 4821" or "4821"), by its phone
 * (in any format `normalizePhone` reads), or by name (every word of the query is in it, ignoring case
 * and accents). Only open Reservations are searched, because a Pickup Code is unique only among them,
 * and a No-show is not handed over, so it is left out too.
 */
export async function searchOpen(db: Database, query: string, locale: Locale = DEFAULT_LOCALE): Promise<DeskReservation[]> {
  const text = cut(query);
  if (text === "") return [];
  const code = parsePickupCode(text);
  const phone = normalizePhone(text);
  const words = fold(text).split(/\s+/);

  // An open Reservation of an earlier day is always a No-show, so the database need not return it.
  const rows = await db
    .select()
    .from(reservations)
    .where(and(inArray(reservations.status, [...OPEN_STATUSES]), gte(reservations.pickupDate, pragueDate(now()))))
    .orderBy(asc(reservations.pickupDate), asc(reservations.pickupTime), asc(reservations.id));

  const matching = rows.filter((row) => {
    if (code !== null && row.pickupCode === code) return true;
    if (phone !== null && row.customerPhone === phone) return true;
    const name = fold(row.customerName);
    return words.every((word) => name.includes(word));
  });
  // The No-show rule lives in the view builder: a closed day shows as "no_show" there.
  return (await loadDeskReservations(db, matching, locale)).filter((r) => r.status !== "no_show");
}

/** One Reservation by id in any status (a No-show is derived), or null. The pickup view reads it. */
export async function getCounterReservation(
  db: Database,
  id: number,
  locale: Locale = DEFAULT_LOCALE,
): Promise<DeskReservation | null> {
  const rows = await db.select().from(reservations).where(eq(reservations.id, id));
  return (await loadDeskReservations(db, rows, locale))[0] ?? null;
}
