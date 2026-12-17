/**
 * The reservations desk: every Reservation of one pickup day, as Staff see it, and the packing list.
 * Confirming, declining and picking up are in `service.ts` next to `cancelReservation`; finding one
 * Reservation at the counter is in `counter.ts`.
 */

import { asc, eq, inArray } from "drizzle-orm";
import { loadClosesAt } from "@/db/availability";
import type { Database } from "@/db/client";
import { products, reservationItems, reservations } from "@/db/schema";
import { localize } from "@/i18n/localized";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { now } from "@/lib/clock";
import { type PaymentMethod, paidWith } from "@/payments/service";
import { type PhoneVerifiedBy, phoneVerifiedBy } from "./channel";
import { totalMinor } from "./limits";
import type { Channel, PaymentState, ReservationStatus } from "./service";
import { isNoShow, isOpen } from "./status";

export type DeskReservation = {
  id: number;
  pickupCode: string;
  /** "no_show" is derived with `isNoShow`, never stored. */
  status: ReservationStatus | "no_show";
  /** Separate from the status: "unpaid" means the total is paid at the counter. */
  paymentState: PaymentState;
  /** How a "paid" Reservation was paid (its oldest payment not refunded); null otherwise. */
  paidBy: PaymentMethod | null;
  /** A "paid" Reservation whose payment is to be given back (cancelled before the Cutoff): for a transfer, Staff do it by hand. */
  refundDue: boolean;
  channel: Channel;
  name: string;
  /** E.164, for a tel: link. */
  phone: string;
  /** "staff" when Staff entered the Reservation after a call (ADR 0002), null when the number is not verified by Staff. */
  phoneVerifiedBy: PhoneVerifiedBy;
  note: string | null;
  /** The Prague calendar date, "YYYY-MM-DD". */
  pickupDate: string;
  /** "HH:mm". */
  pickupTime: string;
  items: { productId: number; name: string; quantity: number; unitPriceMinor: number }[];
  totalMinor: number;
};

/**
 * Turns Reservation rows into views: the items of all of them in one query (not one per
 * Reservation), the derived No-show status, and the total. The order of the rows is kept. The desk,
 * the counter search and the packing list all show Reservations this way.
 */
export async function loadDeskReservations(
  db: Database,
  rows: (typeof reservations.$inferSelect)[],
  locale: Locale = DEFAULT_LOCALE,
): Promise<DeskReservation[]> {
  if (rows.length === 0) return [];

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

  // One query for the whole list, and only for the ones that are paid.
  const payments = await paidWith(db, rows.filter((row) => row.paymentState === "paid").map((row) => row.id));
  const closesAt = await loadClosesAt(db);
  const at = now();

  // The items of each Reservation, in the order of the query (item id); one pass, not one filter per row.
  const itemsOf = new Map<number, DeskReservation["items"]>();
  for (const { reservationId, productId, name, quantity, unitPriceMinor } of items) {
    const item = { productId, name: localize(name, locale), quantity, unitPriceMinor };
    const own = itemsOf.get(reservationId);
    if (own) own.push(item);
    else itemsOf.set(reservationId, [item]);
  }
  return rows.map((row): DeskReservation => {
    const own = itemsOf.get(row.id) ?? [];
    return {
      id: row.id,
      pickupCode: row.pickupCode,
      status: isNoShow(row, closesAt, at) ? "no_show" : row.status,
      paymentState: row.paymentState,
      paidBy: payments.get(row.id)?.method ?? null,
      refundDue: payments.get(row.id)?.refundDue ?? false,
      channel: row.channel,
      name: row.customerName,
      phone: row.customerPhone,
      phoneVerifiedBy: phoneVerifiedBy(row.channel),
      note: row.note,
      pickupDate: row.pickupDate,
      pickupTime: row.pickupTime,
      items: own,
      totalMinor: totalMinor(own),
    };
  });
}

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
  const view = await loadDeskReservations(db, rows, locale);

  // The rows came sorted by time and id, and a stable sort keeps that inside each group.
  const group = (r: DeskReservation) => (r.status === "pending" ? 0 : 1);
  return view.sort((a, b) => group(a) - group(b));
}

/** The Reservations of one pickup hour of the packing list. */
export type PackingHour = {
  /** "HH:00", e.g. "15:00" for everything from 15:00 to 15:59. */
  hour: string;
  /** By pickup time, then id. */
  reservations: DeskReservation[];
};

/**
 * What is still to prepare on a day: the pending and confirmed Reservations (not picked up, not
 * cancelled, not No-shows), grouped by pickup hour with the hours in order, so the baker can pack
 * ahead. 14:45 and 15:00 are different hours, 15:00 and 15:45 the same one.
 */
export async function packingList(db: Database, date: string, locale: Locale = DEFAULT_LOCALE): Promise<PackingHour[]> {
  // The status of a view is derived, so a No-show is "no_show" and is not open.
  const toPrepare = (await listDay(db, date, locale)).filter((r) => isOpen(r.status));
  // `listDay` puts the pending ones first; the packing list goes by time.
  toPrepare.sort((a, b) => a.pickupTime.localeCompare(b.pickupTime) || a.id - b.id);

  const hours: PackingHour[] = [];
  for (const reservation of toPrepare) {
    const hour = `${reservation.pickupTime.slice(0, 2)}:00`;
    const last = hours.at(-1);
    if (last?.hour === hour) last.reservations.push(reservation);
    else hours.push({ hour, reservations: [reservation] });
  }
  return hours;
}
