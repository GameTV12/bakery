/**
 * The shopping list as a pure function: the pieces to bake per Product and the recipe lines (the amounts of
 * ingredients per ONE piece) give the amounts to buy. `service.ts` loads the pieces from the Bake Plans.
 */

import type { IngredientUnit } from "./fields";

export type PiecesOfProduct = { productId: number; pieces: number };
/** One line of a recipe: `amount` of the ingredient per piece of the Product. */
export type RecipeLine = { productId: number; name: string; amount: number; unit: IngredientUnit };
export type ShoppingLine = { name: string; unit: IngredientUnit; amount: number };

export type Shopping = {
  lines: ShoppingLine[];
  /** The Products with pieces to bake and no recipe line: they are not in the lines. */
  withoutRecipe: number[];
};

/** Amounts have at most 3 decimals: summing them in floats leaves noise, so every sum is rounded back to 3. */
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** The same ingredient is the same trimmed name, whatever its case. */
const nameKey = (name: string): string => name.trim().toLowerCase();

/**
 * Sums the amount of every ingredient over the Products. An ingredient is the same name (trimmed, case-insensitive: the
 * first spelling wins) in the same unit; the same name in another unit is a line of its own. Sorted by name (Czech
 * collation), then unit. Products with no pieces are ignored.
 */
export function shoppingLines(pieces: PiecesOfProduct[], recipe: RecipeLine[]): Shopping {
  const piecesOf = new Map<number, number>();
  for (const { productId, pieces: count } of pieces) piecesOf.set(productId, (piecesOf.get(productId) ?? 0) + count);

  const sums = new Map<string, ShoppingLine>();
  const withRecipe = new Set<number>();
  for (const line of recipe) {
    const count = piecesOf.get(line.productId) ?? 0;
    if (count <= 0) continue;
    withRecipe.add(line.productId);
    const key = `${nameKey(line.name)}\u0000${line.unit}`;
    const sum = sums.get(key) ?? { name: line.name.trim(), unit: line.unit, amount: 0 };
    sum.amount = round3(sum.amount + line.amount * count);
    sums.set(key, sum);
  }

  const lines = [...sums.values()].sort((a, b) => a.name.localeCompare(b.name, "cs") || a.unit.localeCompare(b.unit));
  const withoutRecipe = [...piecesOf].filter(([productId, count]) => count > 0 && !withRecipe.has(productId)).map(([productId]) => productId);
  return { lines, withoutRecipe };
}

/** A number with up to two decimals and a decimal comma: 6.6 -> "6,6". */
function czechNumber(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, "").replace(".", ",");
}

/**
 * An amount for a shopping list: g from 1000 as kg and ml from 1000 as l (up to two decimals, a decimal comma), pieces
 * rounded UP to a whole number (nobody buys half an egg).
 */
export function formatAmount(amount: number, unit: IngredientUnit): string {
  const value = round3(amount);
  if (unit === "ks") return `${Math.ceil(value)} ks`;
  if (Math.round(value * 100) / 100 >= 1000) return `${czechNumber(value / 1000)} ${unit === "g" ? "kg" : "l"}`;
  return `${czechNumber(value)} ${unit}`;
}
