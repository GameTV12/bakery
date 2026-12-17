/**
 * The owner's 14-day overview: what is reserved per day and Product (for buying ingredients), and the
 * Reservations of each day with when they came in. Big and made-to-order ones are flagged.
 */

import { and, desc, eq, gte, inArray, lte, ne } from "drizzle-orm";
import type { Database } from "@/db/client";
import { MENU_ORDER } from "@/db/menu";
import { categories, products, reservations } from "@/db/schema";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { addDays, now, pragueDate, pragueInstant } from "@/lib/clock";
import { BOOKABLE_DAYS } from "@/lib/availability";
import { loadDeskReservations } from "@/reservations/desk";
import { decideByLimits } from "@/reservations/limits";
import type { ReservationStatus } from "@/reservations/service";
import { loadSettings } from "@/settings/service";

export type OverviewReservation = {
  id: number;
  pickupCode: string;
  name: string;
  /** "HH:mm". */
  pickupTime: string;
  /** When it came in. */
  createdAt: Date;
  /** Derived: a Reservation nobody picked up by closing is "no_show". Cancelled ones are not in the overview. */
  status: Exclude<ReservationStatus, "cancelled"> | "no_show";
  items: { name: string; quantity: number; madeToOrder: boolean }[];
  /** Some item's Product is made to order. */
  madeToOrder: boolean;
  /** The limits for new Customers in the settings (500 Kč and 10 pieces of one Product by default) would not have confirmed it at once. */
  big: boolean;
};

export type OverviewDay = {
  /** The Prague calendar date. */
  date: string;
  /** Reserved pieces per Product, in menu order. */
  products: { productId: number; name: string; madeToOrder: boolean; pieces: number }[];
  /** Newest first. */
  reservations: OverviewReservation[];
};

export type Overview = {
  /** Only days that have Reservations, in date order. */
  days: OverviewDay[];
  /** With `onlyNew`: yesterday 00:00 Prague time, the start of what counts as new; otherwise null. */
  since: Date | null;
};

export async function overview(
  db: Database,
  { onlyNew, locale = DEFAULT_LOCALE }: { onlyNew: boolean; locale?: Locale },
): Promise<Overview> {
  const today = pragueDate(now());
  const lastDay = addDays(today, BOOKABLE_DAYS - 1);
  const since = onlyNew ? pragueInstant(addDays(today, -1), "00:00") : null;

  const rows = await db
    .select()
    .from(reservations)
    .where(
      and(
        ne(reservations.status, "cancelled"),
        gte(reservations.pickupDate, today),
        lte(reservations.pickupDate, lastDay),
        since ? gte(reservations.createdAt, since) : undefined,
      ),
    )
    .orderBy(desc(reservations.createdAt), desc(reservations.id));
  if (rows.length === 0) return { days: [], since };

  // The desk's view builder gives the items (names already in the asked language), the derived
  // status and the prices; it keeps the order of the rows.
  const views = await loadDeskReservations(db, rows, locale);
  const limits = await loadSettings(db);

  // Menu order and the made-to-order flag of every Product that appears.
  const productIds = [...new Set(views.flatMap((v) => v.items.map((i) => i.productId)))];
  const menu = await db
    .select({ id: products.id, madeToOrder: products.madeToOrder })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(inArray(products.id, productIds))
    .orderBy(...MENU_ORDER);
  const menuOrder = new Map(menu.map((p, i) => [p.id, { madeToOrder: p.madeToOrder, order: i }]));

  // Per day, its Products by id too, so that an item finds its Product without a scan.
  const byDate = new Map<string, { day: OverviewDay; product: Map<number, OverviewDay["products"][number]> }>();
  for (const [index, view] of views.entries()) {
    let entry = byDate.get(view.pickupDate);
    if (!entry) {
      entry = { day: { date: view.pickupDate, products: [], reservations: [] }, product: new Map() };
      byDate.set(view.pickupDate, entry);
    }
    const { day, product: dayProducts } = entry;
    const items = view.items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      madeToOrder: menuOrder.get(i.productId)?.madeToOrder ?? false,
    }));
    day.reservations.push({
      id: view.id,
      pickupCode: view.pickupCode,
      name: view.name,
      pickupTime: view.pickupTime,
      createdAt: rows[index].createdAt,
      status: view.status as OverviewReservation["status"],
      items,
      madeToOrder: items.some((i) => i.madeToOrder),
      big: decideByLimits(view.items, limits) !== "confirmed",
    });

    for (const item of view.items) {
      const known = dayProducts.get(item.productId);
      if (known) known.pieces += item.quantity;
      else {
        const added = {
          productId: item.productId,
          name: item.name,
          madeToOrder: menuOrder.get(item.productId)?.madeToOrder ?? false,
          pieces: item.quantity,
        };
        day.products.push(added);
        dayProducts.set(item.productId, added);
      }
    }
  }

  const days = [...byDate.values()].map((e) => e.day).sort((a, b) => a.date.localeCompare(b.date));
  for (const day of days) {
    day.products.sort((a, b) => (menuOrder.get(a.productId)?.order ?? 0) - (menuOrder.get(b.productId)?.order ?? 0));
  }
  return { days, since };
}
