/**
 * The reservations desk: every Reservation of one pickup day, as Staff see it. Confirming and
 * declining are in `service.ts` next to `cancelReservation`.
 */

import { asc, eq, inArray } from "drizzle-orm";
import { loadClosesAt } from "@/db/availability";
import type { Database } from "@/db/client";
import { products, reservationItems, reservations } from "@/db/schema";
import { localize } from "@/i18n/localized";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { now } from "@/lib/clock";
import { totalMinor } from "./limits";
import type { Channel, ReservationStatus } from "./service";
import { isNoShow } from "./status";

export type DeskReservation = {
  id: number;
  pickupCode: string;
  /** "no_show" is derived with `isNoShow`, never stored. */
  status: ReservationStatus | "no_show";
  channel: Channel;
  name: string;
  /** E.164, for a tel: link. */
  phone: string;
  note: string | null;
  /** "HH:mm". */
  pickupTime: string;
  items: { productId: number; name: string; quantity: number; unitPriceMinor: number }[];
  totalMinor: number;
};

/**
 * Every Reservation of a pickup date (cancelled and picked-up ones too). Reservations still waiting
 * for Staff to confirm come first, then all the others, each group by pickup time and then by id.
 * A pending Reservation whose day has closed is a No-show and goes with the others.
 */
export async function listDay(db: Database, date: string, locale: Locale = DEFAULT_LOCALE): Promise<DeskReservation[]> {
  const rows = await db
    .select()
    .from(reservations)
    .where(eq(reservations.pickupDate, date))
    .orderBy(asc(reservations.pickupTime), asc(reservations.id));
  if (rows.length === 0) return [];

  // All the items of the day in one query, not one per Reservation.
  const items = await db
    .select({
      reservationId: reservationItems.reservationId,
      productId: reservationItems.productId,
      name: products.name,
      quantity: reservationItems.quantity,
      unitPriceMinor: reservationItems.unitPriceMinor,
    })
    .from(reservationItems)
    .innerJoin(products, eq(reservationItems.productId, products.id))
    .where(inArray(reservationItems.reservationId, rows.map((r) => r.id)))
    .orderBy(asc(reservationItems.id));

  const closesAt = await loadClosesAt(db);
  const at = now();
  const view = rows.map((row): DeskReservation => {
    const own = items
      .filter((i) => i.reservationId === row.id)
      .map(({ productId, name, quantity, unitPriceMinor }) => ({
        productId,
        name: localize(name, locale),
        quantity,
        unitPriceMinor,
      }));
    return {
      id: row.id,
      pickupCode: row.pickupCode,
      status: isNoShow(row, closesAt, at) ? "no_show" : row.status,
      channel: row.channel,
      name: row.customerName,
      phone: row.customerPhone,
      note: row.note,
      pickupTime: row.pickupTime,
      items: own,
      totalMinor: totalMinor(own),
    };
  });

  // The rows came sorted by time and id, and a stable sort keeps that inside each group.
  const group = (r: DeskReservation) => (r.status === "pending" ? 0 : 1);
  return view.sort((a, b) => group(a) - group(b));
}
