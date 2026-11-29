import { beforeAll, describe, expect, it } from "vitest";
import type { LocalizedText } from "@/i18n/localized";
import { getDb } from "./client";
import { getMenu } from "./menu";
import { categories, products } from "./schema";

const db = getDb();

async function addCategory(slug: string, name: string, sortOrder: number) {
  const [row] = await db
    .insert(categories)
    .values({ slug, name: { cs: name }, sortOrder })
    .returning();
  return row;
}

async function addProduct(product: {
  categoryId: number;
  slug: string;
  name: LocalizedText;
  priceMinor: number;
  sortOrder: number;
  photo?: string;
}) {
  await db.insert(products).values({
    ...product,
    description: { cs: `Popis: ${product.name.cs}` },
  });
}

beforeAll(async () => {
  // Every test file starts from empty tables (see tests/setup.ts).
  const pecivo = await addCategory("pecivo", "Pečivo", 2);
  const chleby = await addCategory("chleby", "Chleby", 1);
  await addCategory("kolace", "Koláče", 3); // no Products: must not show up
  await addProduct({ categoryId: pecivo.id, slug: "rohlik", name: { cs: "Rohlík" }, priceMinor: 450, sortOrder: 2, photo: "/products/rohlik.webp" });
  await addProduct({ categoryId: pecivo.id, slug: "houska", name: { cs: "Houska" }, priceMinor: 500, sortOrder: 1 });
  await addProduct({
    categoryId: chleby.id,
    slug: "zitny",
    name: { cs: "Žitný chléb", en: "Rye bread" },
    priceMinor: 7900,
    sortOrder: 1,
  });
});

describe("getMenu", () => {
  it("groups Products by category, categories and Products in sort order", async () => {
    const menu = await getMenu(db, "cs");
    expect(menu.map((c) => c.name)).toEqual(["Chleby", "Pečivo"]);
    expect(menu[1].products.map((p) => p.name)).toEqual(["Houska", "Rohlík"]);
  });

  it("leaves out categories without Products", async () => {
    const menu = await getMenu(db, "cs");
    expect(menu.map((c) => c.slug)).not.toContain("kolace");
  });

  it("shows the translation when there is one", async () => {
    const menu = await getMenu(db, "en");
    expect(menu[0].products[0].name).toBe("Rye bread");
  });

  it("falls back to Czech when a translation is missing", async () => {
    const menu = await getMenu(db, "vi");
    expect(menu[0].name).toBe("Chleby");
    expect(menu[0].products[0].name).toBe("Žitný chléb");
    expect(menu[1].products[0].description).toBe("Popis: Houska");
  });

  it("returns prices as numbers in haléře", async () => {
    const menu = await getMenu(db, "cs");
    expect(menu[0].products[0].priceMinor).toBe(7900);
    expect(typeof menu[1].products[1].priceMinor).toBe("number");
  });

  it("returns each Product's photo, and null when it has none", async () => {
    const menu = await getMenu(db, "cs");
    const byName = new Map(menu.flatMap((c) => c.products).map((p) => [p.name, p]));
    expect(byName.get("Rohlík")?.photo).toBe("/products/rohlik.webp");
    expect(byName.get("Houska")?.photo).toBeNull();
  });
});
