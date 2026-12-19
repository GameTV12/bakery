import { randomUUID } from "node:crypto";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { TRANSLATED_LOCALES, type TranslatedLocale } from "../i18n/locale";
import { servingRun } from "../lib/availability";
import { addDays, now, pragueDate, pragueTime } from "../lib/clock";
import { PAYMENT_CURRENCY, paymentOrder } from "../payments/spayd";
import type { StaffRole } from "../staff/roles";
import type { Database, Tx } from "./client";
import {
  DEMO_CATALOG,
  DEMO_SETTINGS,
  DEMO_RESERVATIONS,
  FROZEN_RUNS,
  type DemoReservation,
  type DemoRun,
} from "./demo-data";
import { generateReservations, type GeneratedReservation } from "./demo-generated";
import { DEMO_DESCRIPTORS } from "./demo-descriptors";
import { demoRunResults } from "./demo-history";
import { DEMO_RECIPES } from "./demo-recipes";
import { DEMO_CATEGORY_TRANSLATIONS, DEMO_PRODUCT_TRANSLATIONS } from "./demo-translations";
import { productPhotoPath } from "./photos";
import {
  account,
  bakePlanVisits,
  bakeRunOverrides,
  bankMovements,
  categories,
  payments,
  productPhotos,
  products,
  recipeIngredients,
  reservationItems,
  reservations,
  runResults,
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

/** The demo baker (Staff): sees only the Bake Plan and its print view. Public on purpose, like the owner. */
export const DEMO_BAKER = {
  name: "Pekař",
  email: "pekar@bakery8.test",
  password: "bakery8-demo",
};

type Status = "pending" | "confirmed" | "picked_up" | "cancelled";

const HOUR = 3_600_000;

export type SeedOptions = {
  /**
   * Only the hand-written story's Reservations (`DEMO_RESERVATIONS`), none of the generated ones. The e2e tests pin the
   * story's numbers, so `e2e/global-setup.ts` seeds this way.
   */
  storyOnly?: boolean;
};

/**
 * Resets the demo to a state relative to now(): all Reservations (the story, and generated ones so that every day from
 * 7 days back to 13 days ahead has 6 to 12), the catalog (the Czech texts, the translations of
 * demo-translations.ts and the search descriptors of demo-descriptors.ts: whatever the owner changed in them goes),
 * the Standard Schedule with the days' own numbers, a recipe for every Product (demo-recipes.ts), eight weeks of Run Results, the settings (opening hours, after-Cutoff share, limits) and the
 * owner and baker accounts. Safe to run any number of times, but it deletes every Reservation and every catalog change that is
 * not in the demo data. Production seeds it by hand.
 */
export async function seedDemo(db: Database, options: SeedOptions = {}): Promise<void> {
  const instant = now();
  const ownerHash = await hashPassword(DEMO_OWNER.password);
  const bakerHash = await hashPassword(DEMO_BAKER.password);
  await db.transaction(async (tx) => {
    await tx.delete(reservations); // the items go with them
    await tx.delete(bankMovements); // the matched ones went with their Reservations; the unmatched ones are the old demo's
    await tx.delete(bakePlanVisits); // the demo starts as if nobody had opened a plan
    await tx.delete(bakeRunOverrides); // the schedule below is the demo's, with no day of its own
    await tx.delete(runResults); // the history below is the demo's
    const catalog = await seedCatalog(tx);
    await tx.delete(productPhotos); // after the catalog: a Product that had an upload has its stock photo again
    await seedSchedule(tx, catalog);
    await seedRecipes(tx, catalog);
    await tx
      .insert(settings)
      .values({ id: 1, ...DEMO_SETTINGS })
      .onConflictDoUpdate({ target: settings.id, set: DEMO_SETTINGS });
    await seedRunResults(tx, catalog, instant);
    await seedReservations(tx, catalog, instant, options.storyOnly === true);
    await seedStaffAccount(tx, { ...DEMO_OWNER, role: "owner" }, ownerHash);
    await seedStaffAccount(tx, { ...DEMO_BAKER, role: "baker" }, bakerHash);
  });
}

/** One text per translated language, taken from a demo translation with `pick` (the Czech text is not in it). */
function textsInTranslatedLocales<T>(
  translation: Record<TranslatedLocale, T>,
  pick: (text: T) => string,
): Record<TranslatedLocale, string> {
  return Object.fromEntries(TRANSLATED_LOCALES.map((locale) => [locale, pick(translation[locale])])) as Record<TranslatedLocale, string>;
}

type CatalogEntry = { id: number; priceMinor: number; runs: DemoRun[] };

/** Upserts categories and Products by slug (so IDs stay stable) and removes the rest. */
async function seedCatalog(tx: Tx): Promise<Map<string, CatalogEntry>> {
  const catalog = new Map<string, CatalogEntry>();
  for (const [categoryIndex, category] of DEMO_CATALOG.entries()) {
    const categoryTranslation = DEMO_CATEGORY_TRANSLATIONS[category.slug];
    if (!categoryTranslation) throw new Error(`Demo category ${category.slug} has no translations`);
    const categoryValues = { name: { cs: category.name, ...categoryTranslation }, sortOrder: categoryIndex + 1 };
    const [row] = await tx
      .insert(categories)
      .values({ slug: category.slug, ...categoryValues })
      .onConflictDoUpdate({ target: categories.slug, set: categoryValues })
      .returning({ id: categories.id });

    for (const [productIndex, p] of category.products.entries()) {
      const translation = DEMO_PRODUCT_TRANSLATIONS[p.slug];
      if (!translation) throw new Error(`Demo Product ${p.slug} has no translations`);
      const values = {
        categoryId: row.id,
        name: { cs: p.name, ...textsInTranslatedLocales(translation, (text) => text.name) },
        description: { cs: p.description, ...textsInTranslatedLocales(translation, (text) => text.description) },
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

/** Every recipe line goes (the owner's too), and the demo's come back: one recipe per demo Product. */
async function seedRecipes(tx: Tx, catalog: Map<string, CatalogEntry>): Promise<void> {
  await tx.delete(recipeIngredients);
  const rows = [...catalog].flatMap(([slug, entry]) => {
    const recipe = DEMO_RECIPES[slug];
    if (!recipe) throw new Error(`Demo Product ${slug} has no recipe`);
    return recipe.map((line) => ({ productId: entry.id, ...line }));
  });
  await tx.insert(recipeIngredients).values(rows);
}

/** Eight weeks of Run Results before today, so the suggestions of the evening feedback have something to say. */
async function seedRunResults(tx: Tx, catalog: Map<string, CatalogEntry>, instant: Date): Promise<void> {
  const rows = demoRunResults(
    pragueDate(instant),
    DEMO_CATALOG.flatMap((category) => category.products),
    DEMO_SETTINGS,
  ).map(({ slug, ...row }) => {
    const entry = catalog.get(slug);
    if (!entry) throw new Error(`Demo history: unknown Product ${slug}`);
    return { productId: entry.id, ...row };
  });
  // Chunks, so that one statement stays far below the 65,535 parameters Postgres allows.
  for (let from = 0; from < rows.length; from += 1000) await tx.insert(runResults).values(rows.slice(from, from + 1000));
}

/** "R-" and four digits: distinct for the first 9000 Reservations, as 7919 and 9000 share no factor. */
function pickupCode(index: number): string {
  return `R-${1000 + (((index + 1) * 7919) % 9000)}`;
}

function statusOf(template: DemoReservation, timeNow: string): Status {
  if (template.status !== "served") return template.status;
  return template.pickupTime <= timeNow ? "picked_up" : "confirmed";
}

/** `payment_state` from the payments, by the rule of `syncPaymentState` (src/payments/service.ts): any not refunded is "paid", otherwise any is "refunded", otherwise "unpaid". */
function paymentStateOf(paymentRows: { refundedAt: Date | null }[]): "unpaid" | "paid" | "refunded" {
  return paymentRows.some((row) => row.refundedAt === null) ? "paid" : paymentRows.length > 0 ? "refunded" : "unpaid";
}

async function seedReservations(tx: Tx, catalog: Map<string, CatalogEntry>, instant: Date, storyOnly: boolean): Promise<void> {
  const today = pragueDate(instant);
  const timeNow = pragueTime(instant);

  const generated: GeneratedReservation[] = storyOnly
    ? []
    : generateReservations({
        today,
        products: DEMO_CATALOG.flatMap((category) => category.products),
        story: DEMO_RESERVATIONS,
        frozen: FROZEN_RUNS,
      });

  for (const [index, template] of [...DEMO_RESERVATIONS, ...generated].entries()) {
    const payment = "payment" in template ? template.payment : undefined;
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

    // A bank transfer, the way the desk's "simulate-payment" makes one: a payment of the whole total with the id
    // `DEMO-<Reservation id>`, and the bank movement that it matched. A refunded one was sent back by Staff after the
    // cancellation, the way a transfer is: `refund_due` stays set, and there is no refund id.
    const paymentRows =
      payment === undefined
        ? []
        : [{ refundedAt: payment === "refunded" ? new Date(Math.min(instant.getTime(), cancelledAt!.getTime() + HOUR)) : null }];

    const [reservation] = await tx
      .insert(reservations)
      .values({
        pickupCode: pickupCode(index),
        status,
        paymentState: paymentStateOf(paymentRows),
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

    if (payment !== undefined) {
      const amountMinor = items.reduce((sum, { row }) => sum + row.quantity * row.unitPriceMinor, 0);
      const order = paymentOrder({ reservationId: reservation.id, amountMinor });
      const paidAt = new Date(createdAt.getTime() + 10 * 60_000);
      const movementId = `DEMO-${reservation.id}`;
      await tx.insert(bankMovements).values({
        movementId,
        amountMinor,
        currency: PAYMENT_CURRENCY,
        variableSymbol: order.variableSymbol,
        receivedAt: paidAt,
        reservationId: reservation.id,
      });
      await tx.insert(payments).values({
        reservationId: reservation.id,
        method: "bank_transfer",
        externalId: movementId,
        paymentIntentId: null,
        amountMinor,
        paidAt,
        refundDue: payment === "refunded",
        refundedAt: paymentRows[0].refundedAt,
      });
    }
  }
}

/** Creates a Staff account if no user has that email, and on every run resets the password and the role. */
async function seedStaffAccount(tx: Tx, staff: { name: string; email: string; role: StaffRole }, passwordHash: string): Promise<void> {
  const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, staff.email));
  const userId = existing?.id ?? randomUUID();
  if (!existing) {
    await tx.insert(user).values({
      id: userId,
      name: staff.name,
      email: staff.email,
      emailVerified: true,
      role: staff.role,
    });
  } else {
    await tx.update(user).set({ role: staff.role, updatedAt: sql`now()` }).where(eq(user.id, userId));
  }

  const isCredential = and(eq(account.userId, userId), eq(account.providerId, "credential"));
  const updated = await tx
    .update(account)
    .set({ password: passwordHash, updatedAt: sql`now()` })
    .where(isCredential)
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
