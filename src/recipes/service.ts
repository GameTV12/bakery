/**
 * Recipes and the Shopping List. A Recipe is the ingredients of a Product with the amount per ONE piece; the Shopping
 * List sums them over the pieces the Bake Plans of the coming days bake. The sum is the pure `shopping.ts`; this loads
 * the data and stores the recipes.
 */

import { asc, eq } from "drizzle-orm";
import { bakePlan } from "@/bake-plan/service";
import type { Database } from "@/db/client";
import { MENU_ORDER } from "@/db/menu";
import { categories, products, recipeIngredients } from "@/db/schema";
import { localize } from "@/i18n/localized";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { addDays } from "@/lib/clock";
import type { SaveResult } from "@/lib/save-result";
import {
  INGREDIENT_AMOUNT_DECIMALS,
  INGREDIENT_AMOUNT_MAX,
  INGREDIENT_NAME_MAX,
  type IngredientUnit,
  isIngredientUnit,
} from "./fields";
import { type ShoppingLine, shoppingLines } from "./shopping";

/** A line of a recipe: `amount` of the ingredient goes into one piece. */
export type RecipeEntry = { name: string; amount: number; unit: IngredientUnit };

/** What the recipe form sends: the amount is NaN when the text is no number, the unit is whatever the form had. */
export type RecipeEntryInput = { name: string; amount: number; unit: string };

export type RecipeError = "name" | "amount" | "unit" | "duplicate";

const ERROR_ORDER: RecipeError[] = ["name", "amount", "unit", "duplicate"];

/** The lines of a Product's recipe, in the order they were saved. */
export async function getRecipe(db: Database, productId: number): Promise<RecipeEntry[]> {
  return db
    .select({ name: recipeIngredients.name, amount: recipeIngredients.amount, unit: recipeIngredients.unit })
    .from(recipeIngredients)
    .where(eq(recipeIngredients.productId, productId))
    .orderBy(asc(recipeIngredients.id));
}

/** Every ingredient name used by any recipe, once (the first spelling), in Czech order: the choices the form offers, so the same name is typed the same way. */
export async function ingredientNames(db: Database): Promise<string[]> {
  const rows = await db.select({ name: recipeIngredients.name }).from(recipeIngredients).orderBy(asc(recipeIngredients.id));
  const first = new Map<string, string>();
  for (const { name } of rows) if (!first.has(name.toLowerCase())) first.set(name.toLowerCase(), name);
  return [...first.values()].sort((a, b) => a.localeCompare(b, "cs"));
}

const hasDecimals = (amount: number, places: number): boolean => {
  const scaled = amount * 10 ** places;
  return Math.abs(scaled - Math.round(scaled)) > 1e-6;
};

/**
 * Replaces the whole recipe of a Product with `lines`, in one transaction; an empty list clears it. Every line needs a
 * name (up to 60 characters after trimming), an amount above 0 and up to 10,000 with at most 3 decimals, and a unit
 * (g, ml, ks); a name may come once (any case). Not found: there is no such Product.
 */
export async function setRecipe(db: Database, productId: number, lines: RecipeEntryInput[]): Promise<SaveResult<RecipeError>> {
  const [product] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId));
  if (!product) return { kind: "not_found" };

  const errors = new Set<RecipeError>();
  const seen = new Set<string>();
  const entries: RecipeEntry[] = [];
  for (const line of lines) {
    const name = line.name.trim();
    if (name === "" || name.length > INGREDIENT_NAME_MAX) errors.add("name");
    const { amount } = line;
    if (!Number.isFinite(amount) || amount <= 0 || amount > INGREDIENT_AMOUNT_MAX || hasDecimals(amount, INGREDIENT_AMOUNT_DECIMALS)) errors.add("amount");
    if (!isIngredientUnit(line.unit)) errors.add("unit");
    if (name !== "" && seen.has(name.toLowerCase())) errors.add("duplicate");
    seen.add(name.toLowerCase());
    if (isIngredientUnit(line.unit)) entries.push({ name, amount, unit: line.unit });
  }
  if (errors.size > 0) return { kind: "invalid", errors: ERROR_ORDER.filter((code) => errors.has(code)) };

  await db.transaction(async (tx) => {
    await tx.delete(recipeIngredients).where(eq(recipeIngredients.productId, productId));
    if (entries.length > 0) await tx.insert(recipeIngredients).values(entries.map((entry) => ({ productId, ...entry })));
  });
  return { kind: "saved" };
}

export type ShoppingListView = {
  lines: ShoppingLine[];
  /** The pieces to bake over the days, per Product that has some, in menu order. */
  pieces: { name: string; pieces: number }[];
  /** The names of the Products with pieces and no recipe: they are not in the lines. */
  withoutRecipe: string[];
};

/**
 * What to buy for the Bake Runs of `days` days from `from` on (a Prague date): the `total` of every run of every
 * day's Bake Plan (Counter Stock plus the pieces reserved, so a Reservation that comes in changes the list at
 * once), summed per ingredient over the recipes.
 */
export async function shoppingList(
  db: Database,
  { from, days, locale = DEFAULT_LOCALE }: { from: string; days: number; locale?: Locale },
): Promise<ShoppingListView> {
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const plans = await Promise.all(dates.map((date) => bakePlan(db, date, { locale })));
  const piecesOf = new Map<number, number>();
  for (const plan of plans) for (const run of plan.runs) piecesOf.set(run.productId, (piecesOf.get(run.productId) ?? 0) + run.total);

  const [catalog, recipe] = await Promise.all([
    db
      .select({ id: products.id, name: products.name })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .orderBy(...MENU_ORDER),
    db
      .select({ productId: recipeIngredients.productId, name: recipeIngredients.name, amount: recipeIngredients.amount, unit: recipeIngredients.unit })
      .from(recipeIngredients)
      .orderBy(asc(recipeIngredients.id)),
  ]);

  const { lines, withoutRecipe } = shoppingLines(
    [...piecesOf].map(([productId, pieces]) => ({ productId, pieces })),
    recipe,
  );
  const named = catalog
    .filter((product) => (piecesOf.get(product.id) ?? 0) > 0)
    .map((product) => ({ id: product.id, name: localize(product.name, locale), pieces: piecesOf.get(product.id) ?? 0 }));
  return {
    lines,
    pieces: named.map(({ name, pieces }) => ({ name, pieces })),
    withoutRecipe: named.filter((product) => withoutRecipe.includes(product.id)).map((product) => product.name),
  };
}
