/**
 * The menu page's search, Category filter and sort, and how they are kept in the URL: pure functions on plain data,
 * so the page's client component only holds the state. The menu is 42 Products, so everything runs in the browser.
 */

export const SORTS = ["cena-vzestupne", "cena-sestupne"] as const;
export type MenuSort = (typeof SORTS)[number];

/** `razeni` null is "Doporučené" (the menu's order), `typ` null is "Vše". */
export type MenuQuery = { q: string; typ: string | null; razeni: MenuSort | null };

export type MenuItem = {
  id: number;
  name: string;
  description: string;
  /** Price in Kč including VAT, in haléře. */
  priceMinor: number;
  photo: string | null;
  category: { slug: string; name: string };
  /** The earliest pickup, already formatted for the language ("Nejdříve: zítra v 7:00"), or null when the Product cannot be reserved. */
  earliest: string | null;
};

/** Lower case, without diacritics. NFD splits most marks off; `đ` has none to split, so it is mapped by hand. */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d");
}

/** The Products that match the query, in the menu's order or sorted by price (a stable sort: ties keep the menu's order). */
export function filterMenu(items: readonly MenuItem[], query: MenuQuery): MenuItem[] {
  const needle = fold(query.q.trim());
  const found = items.filter(
    (item) => (query.typ === null || item.category.slug === query.typ) && (needle === "" || fold(item.name).includes(needle)),
  );
  if (query.razeni === "cena-vzestupne") return found.sort((a, b) => a.priceMinor - b.priceMinor);
  if (query.razeni === "cena-sestupne") return found.sort((a, b) => b.priceMinor - a.priceMinor);
  return found;
}

/**
 * Reads the address's parameters. Anything unknown reads as the default; with `categories` (the slugs that exist),
 * so does a `typ` that is not one of them.
 */
export function readMenuQuery(params: URLSearchParams, categories?: readonly string[]): MenuQuery {
  const typ = params.get("typ");
  const razeni = params.get("razeni");
  return {
    q: params.get("q") ?? "",
    typ: typ && (!categories || categories.includes(typ)) ? typ : null,
    razeni: SORTS.find((sort) => sort === razeni) ?? null,
  };
}

/** The parameters to write (without the "?"): a default is left out, so the plain menu has a plain address. */
export function menuQueryString(query: MenuQuery): string {
  const params = new URLSearchParams();
  if (query.q !== "") params.set("q", query.q);
  if (query.typ) params.set("typ", query.typ);
  if (query.razeni) params.set("razeni", query.razeni);
  return params.toString();
}
