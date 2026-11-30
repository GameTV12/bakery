import type { Queryable } from "@/db/client";
import { MENU_ORDER } from "@/db/menu";
import { categories, products } from "@/db/schema";
import type { LocalizedList, LocalizedText } from "@/i18n/localized";
import { eq } from "drizzle-orm";

/** A Product as the assistant knows it, in every language: the Customer may write in any of them. */
export type AssistantProduct = {
  id: number;
  category: LocalizedText;
  name: LocalizedText;
  description: LocalizedText;
  /** {} when none were generated yet. */
  searchDescriptors: LocalizedList;
  priceMinor: number;
  photo: string | null;
};

/** Every Product in menu order. */
export async function loadAssistantCatalog(db: Queryable): Promise<AssistantProduct[]> {
  const rows = await db
    .select({ category: categories.name, product: products })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(...MENU_ORDER);
  return rows.map(({ category, product }) => ({
    id: product.id,
    category,
    name: product.name,
    description: product.description,
    searchDescriptors: product.searchDescriptors ?? {},
    priceMinor: product.priceMinor,
    photo: product.photo,
  }));
}
