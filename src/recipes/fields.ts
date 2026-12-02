import { BOOKABLE_DAYS } from "@/lib/availability";

/** The units of an ingredient: grams, millilitres and pieces. */
export const INGREDIENT_UNITS = ["g", "ml", "ks"] as const;
export type IngredientUnit = (typeof INGREDIENT_UNITS)[number];

export const isIngredientUnit = (value: unknown): value is IngredientUnit =>
  typeof value === "string" && (INGREDIENT_UNITS as readonly string[]).includes(value);

/** The longest name of an ingredient, after trimming. */
export const INGREDIENT_NAME_MAX = 60;
/** The most of one ingredient that goes into one piece of a Product. */
export const INGREDIENT_AMOUNT_MAX = 10_000;
/** An amount has at most this many decimal places (the column is numeric(10,3)). */
export const INGREDIENT_AMOUNT_DECIMALS = 3;

/** The shopping list starts tomorrow (today's baking is already bought for) and covers 1 to this many days: the last is the last bookable day. */
export const SHOPPING_DAYS_MAX = BOOKABLE_DAYS - 1;
/** How many days the shopping list covers when nothing is asked. */
export const SHOPPING_DAYS_DEFAULT = 7;

/** Is this a number of days the shopping list can cover: a whole number from 1 to `SHOPPING_DAYS_MAX`? */
export const isShoppingDays = (days: unknown): days is number =>
  typeof days === "number" && Number.isInteger(days) && days >= 1 && days <= SHOPPING_DAYS_MAX;

/** The `?dni=` of the page: a plain whole number in the range, otherwise the default. */
export function parseShoppingDays(raw: unknown): number {
  if (typeof raw !== "string" || !/^\d{1,3}$/.test(raw)) return SHOPPING_DAYS_DEFAULT;
  const days = Number(raw);
  return isShoppingDays(days) ? days : SHOPPING_DAYS_DEFAULT;
}

/** An amount as typed: plain digits with a decimal comma or point ("2,5"), otherwise NaN (the service refuses it). */
export function parseAmount(text: string): number {
  const value = text.trim();
  return /^\d+(?:[.,]\d+)?$/.test(value) ? Number(value.replace(",", ".")) : Number.NaN;
}
