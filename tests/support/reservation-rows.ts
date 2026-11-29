import type { Database } from "../../src/db/client";
import { categories, products, reservationItems, reservations } from "../../src/db/schema";

/**
 * Rows for service tests that need Reservations of their own (the service that creates them is not
 * what is tested). `insertCatalog()` once per file, `insertReservation(...)` per Reservation.
 */

type Row = typeof reservations.$inferInsert;

export type Catalog = { rohlik: number; kolac: number };

/** Two Products: Rohlík (4,50 Kč, "Roll" in English) and Koláč (25 Kč). */
export async function insertCatalog(db: Database): Promise<Catalog> {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const values = { categoryId: category.id, description: { cs: "" } };
  const [rohlik, kolac] = await db
    .insert(products)
    .values([
      { ...values, slug: "rohlik", name: { cs: "Rohlík", en: "Roll" }, priceMinor: 450 },
      { ...values, slug: "kolac", name: { cs: "Koláč" }, priceMinor: 2500 },
    ])
    .returning({ id: products.id });
  return { rohlik: rohlik.id, kolac: kolac.id };
}

export type NewRow = Partial<Omit<Row, "id" | "customerName" | "customerPhone">> & {
  name?: string;
  phone?: string;
  /** [productId, quantity, unitPriceMinor]; default: 2 Rohlíky. */
  items?: [productId: number, quantity: number, unitPriceMinor: number][];
  /** The oven time of the Bake Run the items take from ("HH:mm"); default 06:00. */
  ovenTime?: string;
};

let rowNumber = 0;

/** Inserts one Reservation with its items and returns its id. Defaults: confirmed, 2026-12-01 at 12:00, a code of its own. */
export async function insertReservation(db: Database, catalog: Catalog, overrides: NewRow = {}): Promise<number> {
  const { items = [[catalog.rohlik, 2, 450]], name, phone, ovenTime = "06:00", ...row } = overrides;
  rowNumber += 1;
  const pickupDate = row.pickupDate ?? "2026-12-01";
  const [created] = await db
    .insert(reservations)
    .values({
      pickupCode: `R-${1000 + rowNumber}`,
      status: "confirmed",
      channel: "web",
      customerName: name ?? `Zákazník ${rowNumber}`,
      customerPhone: phone ?? "+420777123456",
      pickupTime: "12:00",
      createdAt: new Date("2026-12-01T08:00:00+01:00"),
      ...row,
      pickupDate,
    })
    .returning({ id: reservations.id });
  await db.insert(reservationItems).values(
    items.map(([productId, quantity, unitPriceMinor]) => ({
      reservationId: created.id,
      productId,
      quantity,
      unitPriceMinor,
      bakeDate: pickupDate,
      ovenTime,
    })),
  );
  return created.id;
}
