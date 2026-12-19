"use server";

import { redirect } from "next/navigation";
import { TRANSLATED_LOCALES } from "@/i18n/locale";
import { formFile, formInteger, formText } from "@/lib/form-data";
import { parseKc } from "@/lib/money";
import { getServices } from "@/lib/services";
import { type FormResult, formResult } from "@/staff/form-result";
import { requireStaff } from "@/staff/guard";
import { newProductPath, productPath } from "@/staff/paths";
import { createProduct, type ProductError, saveTranslations, type TranslationsError, type TranslationsInput, updateProduct } from "./service";

// Server actions are public POST endpoints: each one checks the session first and every field after.

/**
 * The Product form. Without an `id` it creates the Product and goes to its page; with one it saves
 * it. Saving may take a few seconds: the Czech text is stored first, then the model translates it.
 */
export async function saveProduct(_previous: FormResult<ProductError | "notFound"> | null, form: FormData): Promise<FormResult<ProductError | "notFound">> {
  const idText = formText(form, "id");
  const id = formInteger(form, "id");
  await requireStaff(id === null ? newProductPath() : productPath(id));

  const input = {
    name: formText(form, "name"),
    description: formText(form, "description"),
    categoryId: formInteger(form, "category"),
    priceMinor: parseKc(formText(form, "price")),
    madeToOrder: form.has("madeToOrder"),
    photo: formText(form, "photo") || null,
    photoUpload: await formFile(form, "photoFile"),
  };
  const { db, model } = getServices();

  if (idText === "") {
    const created = await createProduct(db, model, input);
    if (created.kind === "saved") redirect(productPath(created.id));
    return { ok: false, errors: created.errors };
  }
  if (id === null) return { ok: false, errors: ["notFound"] };
  return formResult(await updateProduct(db, model, id, input));
}

/** The translations form of one Product: what the owner typed, for every language but Czech, and the Czech text it was made from. */
export async function saveProductTranslations(
  _previous: FormResult<TranslationsError | "notFound"> | null,
  form: FormData,
): Promise<FormResult<TranslationsError | "notFound">> {
  const id = formInteger(form, "id");
  await requireStaff(id === null ? newProductPath() : productPath(id));
  if (id === null) return { ok: false, errors: ["notFound"] };

  const typed = Object.fromEntries(
    TRANSLATED_LOCALES.map((locale) => [locale, { name: formText(form, `${locale}_name`), description: formText(form, `${locale}_description`) }]),
  ) as TranslationsInput;
  // The Czech text the form was made from: a save that has changed it since makes these translations stale.
  const source = { name: formText(form, "sourceName"), description: formText(form, "sourceDescription") };
  return formResult(await saveTranslations(getServices().db, id, source, typed));
}
