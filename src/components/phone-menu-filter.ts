import { fold } from "@/lib/fold";
import type { PhoneMenu } from "./phone-menu-picker";

/** The Products whose name contains the query (case and diacritics do not matter), by Category in the menu's order; a Category with none is dropped. */
export function filterPhoneMenu(menu: PhoneMenu, query: string): PhoneMenu {
  const needle = fold(query.trim());
  if (needle === "") return menu;
  return menu
    .map((category) => ({ ...category, products: category.products.filter((product) => fold(product.name).includes(needle)) }))
    .filter((category) => category.products.length > 0);
}
