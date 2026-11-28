import type { Database } from "./client";
import { categories, products } from "./schema";

// A few Products of a fictional Prague bakery. Ticket 03 replaces this with the full demo catalog.
// Prices are in haléře (1 Kč = 100 haléřů), including VAT.
const MENU = [
  {
    slug: "chleby",
    name: "Chleby",
    products: [
      ["zitny-chleb", "Žitný chléb", "Kynutý na kvásku, s kmínem a křupavou kůrkou.", 7900],
      ["psenicno-zitny-chleb", "Pšenično-žitný chléb", "Jemný, s tenkou kůrkou. Dobrý ke všemu.", 6900],
      ["spaldovy-bochnik", "Špaldový bochník", "Celozrnná špaldová mouka a trocha slunečnicových semínek.", 8900],
    ],
  },
  {
    slug: "pecivo",
    name: "Pečivo",
    products: [
      ["rohlik", "Rohlík", "Klasický, křupavý, pečený každé ráno.", 450],
      ["houska", "Houska", "Se solí a kmínem na vršku.", 600],
      ["maslovy-croissant", "Máslový croissant", "Listové těsto s máslem, zlatavý a vláčný.", 3900],
    ],
  },
  {
    slug: "sladke",
    name: "Sladké",
    products: [
      ["tvarohovy-kolac", "Tvarohový koláč", "Kynuté těsto, sladký tvaroh a drobenka.", 3500],
      ["makovy-kolac", "Makový koláč", "Kynuté těsto s mákem a špetkou skořice.", 3500],
    ],
  },
] as const;

/** Adds or updates the demo menu. Safe to run any number of times: rows are matched by slug. */
export async function seedMenu(db: Database): Promise<void> {
  for (const [categoryIndex, category] of MENU.entries()) {
    const [row] = await db
      .insert(categories)
      .values({ slug: category.slug, name: { cs: category.name }, sortOrder: categoryIndex + 1 })
      .onConflictDoUpdate({
        target: categories.slug,
        set: { name: { cs: category.name }, sortOrder: categoryIndex + 1 },
      })
      .returning({ id: categories.id });

    for (const [productIndex, [slug, name, description, priceMinor]] of category.products.entries()) {
      const values = {
        categoryId: row.id,
        name: { cs: name },
        description: { cs: description },
        priceMinor,
        sortOrder: productIndex + 1,
      };
      await db
        .insert(products)
        .values({ slug, ...values })
        .onConflictDoUpdate({ target: products.slug, set: values });
    }
  }
}
