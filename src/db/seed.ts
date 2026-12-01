import { randomUUID } from "node:crypto";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { servingRun } from "../lib/availability";
import { addDays, now, pragueDate, pragueTime } from "../lib/clock";
import type { Database, Tx } from "./client";
import {
  DEMO_CATALOG,
  DEMO_SETTINGS,
  DEMO_RESERVATIONS,
  type DemoReservation,
  type DemoRun,
} from "./demo-data";
import { DEMO_DESCRIPTORS } from "./demo-descriptors";
import { productPhotoPath } from "./photos";
import {
  account,
  bakePlanVisits,
  bakeRunOverrides,
  bankMovements,
  categories,
  products,
  reservationItems,
  reservations,
  settings,
  standardSchedule,
  user,
} from "./schema";

/** The demo owner (Staff). The credentials are public on purpose: this is a test site. */
export const DEMO_OWNER = {
  name: "Majitel",
  email: "majitel@bakery8.test",
  password: "bakery8-demo",
};

type Status = "pending" | "confirmed" | "picked_up" | "cancelled";

const HOUR = 3_600_000;

/**
 * Resets the demo to a state relative to now(): all Reservations, the catalog (Czech texts only: the
 * translations go, and the search descriptors are the demo's own from demo-descriptors.ts), the Standard
 * Schedule with the days' own numbers, the settings (opening hours, after-Cutoff share, limits) and the
 * owner account. Safe to run any number of times, but it deletes every Reservation and every catalog change
 * that is not in the demo data.
 * Production seeds it by hand.
 */
export async function seedDemo(db: Database): Promise<void> {
  const instant = now();
  const ownerHash = await hashPassword(DEMO_OWNER.password);
  await db.transaction(async (tx) => {
    await tx.delete(reservations); // the items go with them
    await tx.delete(bankMovements); // the matched ones went with their Reservations; the unmatched ones are the old demo's
    await tx.delete(bakePlanVisits); // the demo starts as if nobody had opened a plan
    await tx.delete(bakeRunOverrides); // the schedule below is the demo's, with no day of its own
    const catalog = await seedCatalog(tx);
    await seedSchedule(tx, catalog);
    await tx
      .insert(settings)
      .values({ id: 1, ...DEMO_SETTINGS })
      .onConflictDoUpdate({ target: settings.id, set: DEMO_SETTINGS });
    await seedReservations(tx, catalog, instant);
    await seedOwner(tx, ownerHash);
  });
}

type CatalogEntry = { id: number; priceMinor: number; runs: DemoRun[] };

/** Upserts categories and Products by slug (so IDs stay stable) and removes the rest. */
async function seedCatalog(tx: Tx): Promise<Map<string, CatalogEntry>> {
  const catalog = new Map<string, CatalogEntry>();
  for (const [categoryIndex, category] of DEMO_CATALOG.entries()) {
    const categoryValues = { name: { cs: category.name }, sortOrder: categoryIndex + 1 };
    const [row] = await tx
      .insert(categories)
      .values({ slug: category.slug, ...categoryValues })
      .onConflictDoUpdate({ target: categories.slug, set: categoryValues })
      .returning({ id: categories.id });

    for (const [productIndex, p] of category.products.entries()) {
      const values = {
        categoryId: row.id,
        name: { cs: p.name },
        description: { cs: p.description },
        priceMinor: p.priceMinor,
        madeToOrder: p.madeToOrder,
        sortOrder: productIndex + 1,
        photo: productPhotoPath(p.slug),
        searchDescriptors: DEMO_DESCRIPTORS[p.slug] ?? null,
      };
      const [saved] = await tx
        .insert(products)
        .values({ slug: p.slug, ...values })
        .onConflictDoUpdate({ target: products.slug, set: values })
        .returning({ id: products.id });
      catalog.set(p.slug, { id: saved.id, priceMinor: p.priceMinor, runs: p.runs });
    }
  }
  await tx.delete(products).where(notInArray(products.slug, [...catalog.keys()]));
  await tx.delete(categories).where(notInArray(categories.slug, DEMO_CATALOG.map((c) => c.slug)));
  return catalog;
}

async function seedSchedule(tx: Tx, catalog: Map<string, CatalogEntry>): Promise<void> {
  await tx.delete(standardSchedule);
  await tx.insert(standardSchedule).values(
    [...catalog.values()].flatMap((p) => p.runs.map((r) => ({ productId: p.id, ...r }))),
  );
}

/** "R-" and four digits: distinct for the first 9000 Reservations, as 7919 and 9000 share no factor. */
function pickupCode(index: number): string {
  return `R-${1000 + (((index + 1) * 7919) % 9000)}`;
}

function statusOf(template: DemoReservation, timeNow: string): Status {
  if (template.status !== "served") return template.status;
  return template.pickupTime <= timeNow ? "picked_up" : "confirmed";
}

async function seedReservations(tx: Tx, catalog: Map<string, CatalogEntry>, instant: Date): Promise<void> {
  const today = pragueDate(instant);
  const timeNow = pragueTime(instant);

  for (const [index, template] of DEMO_RESERVATIONS.entries()) {
    const pickupDate = addDays(today, template.dayOffset);

    const items = template.items.map(([slug, quantity]) => {
      const entry = catalog.get(slug);
      if (!entry) throw new Error(`Demo Reservation ${index}: unknown Product ${slug}`);
      const bakeRun = servingRun(entry.runs, pickupDate, template.pickupTime);
      if (!bakeRun) throw new Error(`Demo Reservation ${index}: ${slug} has no Bake Run before ${template.pickupTime}`);
      return {
        cutoffHours: bakeRun.cutoffHours,
        row: { productId: entry.id, quantity, unitPriceMinor: entry.priceMinor, bakeDate: pickupDate, ovenTime: bakeRun.ovenTime },
      };
    });

    // Made well before the Cutoff of every run it takes from. The day offset is counted in 24 h
    // steps and a day in Prague is up to 25 h long, so there is a margin of a few hours.
    const latestCutoff = Math.max(...items.map((i) => i.cutoffHours));
    const hoursBefore = Math.max(1, latestCutoff - 24 * template.dayOffset + 26);
    const jitterMinutes = (index * 37) % 180;
    const createdAt = new Date(instant.getTime() - hoursBefore * HOUR - jitterMinutes * 60_000);

    const status = statusOf(template, timeNow);
    const cancelledAt = status === "cancelled" ? new Date(createdAt.getTime() + (30 + (index % 25)) * 60_000) : null;

    const [reservation] = await tx
      .insert(reservations)
      .values({
        pickupCode: pickupCode(index),
        status,
        channel: template.channel,
        customerName: template.name,
        customerPhone: template.phone,
        note: template.note ?? null,
        pickupDate,
        pickupTime: template.pickupTime,
        createdAt,
        cancelledAt,
      })
      .returning({ id: reservations.id });

    await tx.insert(reservationItems).values(
      items.map(({ row }) => ({ reservationId: reservation.id, ...row })),
    );
  }
}

/** Creates the owner if no user has that email, and on every run resets the password and the role. */
async function seedOwner(tx: Tx, passwordHash: string): Promise<void> {
  const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, DEMO_OWNER.email));
  const userId = existing?.id ?? randomUUID();
  if (!existing) {
    await tx.insert(user).values({
      id: userId,
      name: DEMO_OWNER.name,
      email: DEMO_OWNER.email,
      emailVerified: true,
      role: "owner",
    });
  } else {
    await tx.update(user).set({ role: "owner", updatedAt: sql`now()` }).where(eq(user.id, userId));
  }

  const isOwnersCredential = and(eq(account.userId, userId), eq(account.providerId, "credential"));
  const updated = await tx
    .update(account)
    .set({ password: passwordHash, updatedAt: sql`now()` })
    .where(isOwnersCredential)
    .returning({ id: account.id });
  if (updated.length === 0) {
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });
  }
}
