import { asc, eq } from "drizzle-orm";
import { localize } from "@/i18n/localized";
import type { Locale } from "@/i18n/locale";
import type { Database } from "./client";
import { categories, products } from "./schema";

export type MenuProduct = {
  id: number;
  slug: string;
  name: string;
  description: string;
  /** Price in Kč including VAT, in haléře. */
  priceMinor: number;
  /** Public path of the photo, or null when the Product has none. */
  photo: string | null;
};

export type MenuCategory = {
  id: number;
  slug: string;
  name: string;
  products: MenuProduct[];
};

/** The order of the menu: categories by sort order, then Products by sort order; ids break ties. Every list of Products on a Staff screen uses it too. */
export const MENU_ORDER = [asc(categories.sortOrder), asc(categories.id), asc(products.sortOrder), asc(products.id)] as const;

/** The menu in the given language: categories with their Products, both in sort order. Empty categories are left out. */
export async function getMenu(db: Database, locale: Locale): Promise<MenuCategory[]> {
  const rows = await db
    .select({ category: categories, product: products })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(...MENU_ORDER);

  const menu: MenuCategory[] = [];
  for (const { category, product } of rows) {
    let group = menu.at(-1);
    if (group?.id !== category.id) {
      group = {
        id: category.id,
        slug: category.slug,
        name: localize(category.name, locale),
        products: [],
      };
      menu.push(group);
    }
    group.products.push({
      id: product.id,
      slug: product.slug,
      name: localize(product.name, locale),
      description: localize(product.description, locale),
      priceMinor: product.priceMinor,
      photo: product.photo,
    });
  }
  return menu;
}
