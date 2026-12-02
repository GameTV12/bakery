"use server";

import { formInteger } from "@/lib/form-data";
import { getServices } from "@/lib/services";
import { type FormResult, formResult } from "@/staff/form-result";
import { requireStaff } from "@/staff/guard";
import { productPath, settingsPath } from "@/staff/paths";
import { parseAmount } from "./fields";
import { type RecipeError, setRecipe } from "./service";

// Server actions are public POST endpoints: each one checks the session first and every field after.

const texts = (form: FormData, name: string): string[] => form.getAll(name).map((value) => (typeof value === "string" ? value : ""));

/**
 * The recipe form of one Product: `product`, and one `name`, `amount` and `unit` per row. A row with an empty name and
 * an empty amount is an empty row of the form and is skipped; a half-filled row is a mistake the service names.
 */
export async function saveRecipe(_previous: FormResult<RecipeError | "notFound"> | null, form: FormData): Promise<FormResult<RecipeError | "notFound">> {
  const productId = formInteger(form, "product");
  await requireStaff(productId === null ? settingsPath() : productPath(productId));
  if (productId === null) return { ok: false, errors: ["notFound"] };

  const names = texts(form, "name");
  const amounts = texts(form, "amount");
  const units = texts(form, "unit");
  const lines = names.flatMap((name, row) => {
    const amount = amounts[row] ?? "";
    if (name.trim() === "" && amount.trim() === "") return [];
    return [{ name, amount: parseAmount(amount), unit: units[row] ?? "" }];
  });
  return formResult(await setRecipe(getServices().db, productId, lines));
}
