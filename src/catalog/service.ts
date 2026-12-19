/**
 * The Product catalog as the owner edits it. The Czech text is the source of truth: saving a Product
 * stores it first (so the save succeeds whatever the model does), and then fills in the translations
 * and search descriptors that are missing. A translation is "missing" when its name or its description
 * is not stored; there is no status column, so a later save simply tries again.
 */

import { and, asc, count, eq, gte, gt, sql } from "drizzle-orm";
import type { Database, Queryable, Tx } from "@/db/client";
import { MENU_ORDER } from "@/db/menu";
import { uploadedPhotoId, uploadedPhotoPath } from "@/db/photos";
import { bakeRunOverrides, categories, productPhotos, products, standardSchedule } from "@/db/schema";
import { LOCALES, TRANSLATED_LOCALES, type TranslatedLocale } from "@/i18n/locale";
import type { LocalizedList, LocalizedText } from "@/i18n/localized";
import { now, pragueDate } from "@/lib/clock";
import type { Model } from "@/lib/model";
import type { Invalid, Saved, SaveResult } from "@/lib/save-result";
import { fits, oneLine, PRICE_MAX_MINOR, PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX } from "./fields";
import { type ProcessedPhoto, processPhoto } from "./photo-upload";
import { PHOTO_CHOICES } from "./photos";
import { generateProductTexts } from "./texts";

/** What the Product form sends: null is a number or choice the form could not read. */
export type ProductInput = {
  name: string;
  description: string;
  categoryId: number | null;
  priceMinor: number | null;
  madeToOrder: boolean;
  /** A stock photo's path, the Product's own upload's path (which keeps it), or null for none. A `photoUpload` wins over it. */
  photo: string | null;
  /** The bytes of a photo the owner chose to upload (see `processPhoto`). Missing or null: no new photo. */
  photoUpload?: Uint8Array | null;
};

export type ProductError = "name" | "description" | "category" | "price" | "photo" | "madeToOrder";

export type TranslationsInput = Record<TranslatedLocale, { name: string; description: string }>;

type ProductRow = typeof products.$inferSelect;

/** Lower-case ASCII words joined by single dashes, accents dropped: "Ořechový chléb" -> "orechovy-chleb". Nothing left: "vyrobek". */
function slugOf(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? "vyrobek" : slug;
}

/** The sort order after the last Product of a category. */
async function endOfCategory(tx: Queryable, categoryId: number): Promise<number> {
  const [last] = await tx
    .select({ last: sql<number>`coalesce(max(${products.sortOrder}), 0)` })
    .from(products)
    .where(eq(products.categoryId, categoryId));
  return last.last + 1;
}

/**
 * The wrong fields of a Product, all of them, in the order of the form. `current` is the stored Product, when there is one.
 * `photoRefused`: the owner sent an upload that is not a picture of a kind we take, or is too big.
 */
async function fieldErrors(
  tx: Queryable,
  input: ProductInput,
  current: ProductRow | null,
  photoRefused: boolean,
): Promise<ProductError[]> {
  const errors: ProductError[] = [];
  if (!fits(input.name, PRODUCT_NAME_MAX)) errors.push("name");
  if (!fits(input.description, PRODUCT_DESCRIPTION_MAX)) errors.push("description");
  const [category] =
    input.categoryId === null ? [] : await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, input.categoryId));
  if (!category) errors.push("category");
  if (input.priceMinor === null || !Number.isInteger(input.priceMinor) || input.priceMinor < 1 || input.priceMinor > PRICE_MAX_MINOR) {
    errors.push("price");
  }
  if (photoRefused || (!input.photoUpload && !photoAllowed(input.photo, current))) errors.push("photo");
  if (input.madeToOrder && current && !current.madeToOrder && (await hasCounterStock(tx, current.id))) errors.push("madeToOrder");
  return errors;
}

/** May `photo` be saved without an upload: no photo, a stock photo, or the Product's own upload (which keeps it)? */
function photoAllowed(photo: string | null, current: ProductRow | null): boolean {
  if (photo === null) return true;
  if (PHOTO_CHOICES.some((choice) => choice.path === photo)) return true;
  return current !== null && uploadedPhotoId(photo) !== null && photo === current.photo;
}

/** Processes the upload of a form, if it has one: the photo, null when it is refused, undefined when there is none. */
async function processUpload(input: ProductInput): Promise<ProcessedPhoto | null | undefined> {
  return input.photoUpload ? processPhoto(input.photoUpload) : undefined;
}

/** Stores an upload and gives the path that the Product's `photo` becomes. */
async function storeUpload(tx: Tx, photo: ProcessedPhoto): Promise<string> {
  const [row] = await tx.insert(productPhotos).values(photo).returning({ id: productPhotos.id });
  return uploadedPhotoPath(row.id);
}

/** Deletes the upload that `photo` names, if it names one. */
async function deleteUpload(tx: Tx, photo: string | null): Promise<void> {
  const id = photo === null ? null : uploadedPhotoId(photo);
  if (id !== null) await tx.delete(productPhotos).where(eq(productPhotos.id, id));
}

/** Does a run of the Standard Schedule, or a day from today on, give the Product Counter Stock? A made-to-order Product has none. */
async function hasCounterStock(tx: Queryable, productId: number): Promise<boolean> {
  const [inSchedule] = await tx
    .select({ n: count() })
    .from(standardSchedule)
    .where(and(eq(standardSchedule.productId, productId), gt(standardSchedule.counterStock, 0)));
  const [onDays] = await tx
    .select({ n: count() })
    .from(bakeRunOverrides)
    .where(
      and(
        eq(bakeRunOverrides.productId, productId),
        gte(bakeRunOverrides.bakeDate, pragueDate(now())),
        gt(bakeRunOverrides.counterStock, 0),
      ),
    );
  return inSchedule.n + onDays.n > 0;
}

const oneLined = (input: ProductInput): ProductInput => ({
  ...input,
  name: oneLine(input.name),
  description: oneLine(input.description),
});

/** The translations of a Product that are not complete: the language has no name or no description. */
function missingTranslations(product: Pick<ProductRow, "name" | "description">): TranslatedLocale[] {
  return TRANSLATED_LOCALES.filter((locale) => !product.name[locale] || !product.description[locale]);
}

/**
 * Generates what the Product is missing (translations and descriptor sets) and stores it. A failing
 * model, or any other failure on the way, leaves the Product as it is and writes one line to the log:
 * the save that called this has already stored the Czech data and succeeds anyway.
 */
async function fillMissingTexts(db: Database, model: Model, id: number): Promise<void> {
  try {
    const [product] = await db.select().from(products).where(eq(products.id, id));
    const descriptorsMissing = LOCALES.some((locale) => !product?.searchDescriptors?.[locale]?.length);
    if (!product || (missingTranslations(product).length === 0 && !descriptorsMissing)) return;

    // No transaction is open while the model works.
    const sent = { name: product.name.cs, description: product.description.cs };
    const texts = await generateProductTexts(model, sent);

    await db.transaction(async (tx) => {
      const [current] = await tx.select().from(products).where(eq(products.id, id)).for("update");
      // A newer save changed the Czech text meanwhile: these texts belong to the old one.
      if (!current || current.name.cs !== sent.name || current.description.cs !== sent.description) return;

      const name: LocalizedText = { ...current.name };
      const description: LocalizedText = { ...current.description };
      for (const locale of TRANSLATED_LOCALES) {
        const generated = texts.translations[locale];
        // Whatever is stored by now (the owner may have typed it) stays.
        if (generated && !name[locale]) name[locale] = generated.name;
        if (generated && !description[locale]) description[locale] = generated.description;
      }
      const searchDescriptors: LocalizedList = { ...current.searchDescriptors };
      for (const locale of LOCALES) {
        const generated = texts.descriptors[locale];
        if (generated && !searchDescriptors[locale]?.length) searchDescriptors[locale] = generated;
      }
      await tx.update(products).set({ name, description, searchDescriptors }).where(eq(products.id, id));
    });
  } catch (error) {
    console.error(`Product ${id}: the translations were not generated: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Creates a Product at the end of its category, then generates its texts. The Product is saved whatever the model does. */
export async function createProduct(
  db: Database,
  model: Model,
  rawInput: ProductInput,
): Promise<(Saved & { id: number }) | Invalid<ProductError>> {
  const input = oneLined(rawInput);
  const upload = await processUpload(input);
  const result = await db.transaction(async (tx): Promise<(Saved & { id: number }) | Invalid<ProductError>> => {
    const errors = await fieldErrors(tx, input, null, upload === null);
    if (errors.length > 0) return { kind: "invalid", errors };
    const values = {
      categoryId: input.categoryId!,
      name: { cs: input.name },
      description: { cs: input.description },
      priceMinor: input.priceMinor!,
      madeToOrder: input.madeToOrder,
      sortOrder: await endOfCategory(tx, input.categoryId!),
      photo: upload ? await storeUpload(tx, upload) : input.photo,
    };
    // The slug comes from the name, then "-2", "-3", ... A taken one does not abort the transaction, so
    // two Products created at the same moment each end up with a slug of their own.
    const base = slugOf(input.name);
    for (let n = 1; ; n++) {
      const [created] = await tx
        .insert(products)
        .values({ slug: n === 1 ? base : `${base}-${n}`, ...values })
        .onConflictDoNothing({ target: products.slug })
        .returning({ id: products.id });
      if (created) return { kind: "saved", id: created.id };
    }
  });
  if (result.kind === "saved") await fillMissingTexts(db, model, result.id);
  return result;
}

/**
 * Saves a Product. A changed Czech name or description drops every translation and descriptor in the
 * same write, because an old translation could name the wrong allergen. Afterwards whatever is missing
 * is generated, so a price-only save of a complete Product calls no model and keeps the owner's edits.
 */
export async function updateProduct(db: Database, model: Model, id: number, rawInput: ProductInput): Promise<SaveResult<ProductError>> {
  const input = oneLined(rawInput);
  const upload = await processUpload(input);
  const result = await db.transaction(async (tx): Promise<SaveResult<ProductError>> => {
    const [current] = await tx.select().from(products).where(eq(products.id, id)).for("update");
    if (!current) return { kind: "not_found" };
    const errors = await fieldErrors(tx, input, current, upload === null);
    if (errors.length > 0) return { kind: "invalid", errors };

    const photo = upload ? await storeUpload(tx, upload) : input.photo;
    // The upload that the Product had is gone when another photo, or none, takes its place.
    if (photo !== current.photo) await deleteUpload(tx, current.photo);

    const textChanged = current.name.cs !== input.name || current.description.cs !== input.description;
    await tx
      .update(products)
      .set({
        // The translations go with the Czech text they translate.
        ...(textChanged ? { name: { cs: input.name }, description: { cs: input.description }, searchDescriptors: null } : {}),
        categoryId: input.categoryId!,
        priceMinor: input.priceMinor!,
        madeToOrder: input.madeToOrder,
        photo,
        ...(current.categoryId === input.categoryId ? {} : { sortOrder: await endOfCategory(tx, input.categoryId!) }),
      })
      .where(eq(products.id, id));
    return { kind: "saved" };
  });
  if (result.kind === "saved") await fillMissingTexts(db, model, id);
  return result;
}

/** A translations form is refused with a language when its texts are too long, and as "stale" when the Czech text changed. */
export type TranslationsError = TranslatedLocale | "stale";

/**
 * Stores the translations as the owner typed them, on one line each and trimmed. An emptied field is
 * removed, so that language is missing again and the menu falls back to Czech. The Czech text is never
 * touched and no model is called.
 *
 * `source` is the Czech text the form was made from. When another save has changed it since, the
 * typed translations belong to the old text (an old translation could name the wrong allergen), so
 * nothing is written and the answer is "stale". The other errors are the languages whose texts are too long.
 */
export async function saveTranslations(
  db: Database,
  id: number,
  source: { name: string; description: string },
  input: TranslationsInput,
): Promise<SaveResult<TranslationsError>> {
  const typed = TRANSLATED_LOCALES.map((locale) => ({
    locale,
    name: oneLine(input[locale].name),
    description: oneLine(input[locale].description),
  }));
  const tooLong = typed.filter((t) => t.name.length > PRODUCT_NAME_MAX || t.description.length > PRODUCT_DESCRIPTION_MAX);

  return db.transaction(async (tx: Tx): Promise<SaveResult<TranslationsError>> => {
    const [current] = await tx.select().from(products).where(eq(products.id, id)).for("update");
    if (!current) return { kind: "not_found" };
    if (oneLine(source.name) !== current.name.cs || oneLine(source.description) !== current.description.cs) {
      return { kind: "invalid", errors: ["stale"] };
    }
    if (tooLong.length > 0) return { kind: "invalid", errors: tooLong.map((t) => t.locale) };

    const name: LocalizedText = { cs: current.name.cs };
    const description: LocalizedText = { cs: current.description.cs };
    for (const t of typed) {
      if (t.name) name[t.locale] = t.name;
      if (t.description) description[t.locale] = t.description;
    }
    await tx.update(products).set({ name, description }).where(eq(products.id, id));
    return { kind: "saved" };
  });
}

export type ProductDetails = {
  id: number;
  slug: string;
  categoryId: number;
  /** Czech. */
  name: string;
  /** Czech. */
  description: string;
  priceMinor: number;
  madeToOrder: boolean;
  photo: string | null;
  /** "" where a field is missing. */
  translations: TranslationsInput;
  missing: TranslatedLocale[];
  searchDescriptors: LocalizedList;
};

/** One Product as the editor shows it, or null when there is none. */
export async function getProduct(db: Database, id: number): Promise<ProductDetails | null> {
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) return null;
  const translation = (locale: TranslatedLocale) => ({ name: product.name[locale] ?? "", description: product.description[locale] ?? "" });
  return {
    id: product.id,
    slug: product.slug,
    categoryId: product.categoryId,
    name: product.name.cs,
    description: product.description.cs,
    priceMinor: product.priceMinor,
    madeToOrder: product.madeToOrder,
    photo: product.photo,
    translations: { en: translation("en"), vi: translation("vi"), uk: translation("uk"), ru: translation("ru") },
    missing: missingTranslations(product),
    searchDescriptors: product.searchDescriptors ?? {},
  };
}

export type CatalogProduct = {
  id: number;
  /** Czech. */
  name: string;
  priceMinor: number;
  madeToOrder: boolean;
  photo: string | null;
  missing: TranslatedLocale[];
  /** How many entries of the Standard Schedule the Product has. */
  runCount: number;
};

/** Every category, also an empty one (the editor needs it to put a Product there), with its Products in menu order. */
export async function listCatalog(db: Database): Promise<{ id: number; name: string; products: CatalogProduct[] }[]> {
  const rows = await db
    .select({ product: products })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(...MENU_ORDER);
  const runCounts = await db
    .select({ productId: standardSchedule.productId, n: count() })
    .from(standardSchedule)
    .groupBy(standardSchedule.productId);
  const runCount = new Map(runCounts.map((r) => [r.productId, r.n]));

  const list = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
  return list.map((category) => ({
    id: category.id,
    name: category.name.cs,
    products: rows
      .filter(({ product }) => product.categoryId === category.id)
      .map(({ product }) => ({
        id: product.id,
        name: product.name.cs,
        priceMinor: product.priceMinor,
        madeToOrder: product.madeToOrder,
        photo: product.photo,
        missing: missingTranslations(product),
        runCount: runCount.get(product.id) ?? 0,
      })),
  }));
}
