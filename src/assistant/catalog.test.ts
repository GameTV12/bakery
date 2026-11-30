import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { categories, products } from "@/db/schema";
import { loadAssistantCatalog } from "./catalog";

const db = getDb();

beforeAll(async () => {
  // Every test file starts from empty tables (see tests/setup.ts).
  const [sladke, pecivo] = await db
    .insert(categories)
    .values([
      { slug: "sladke", name: { cs: "Sladké", en: "Sweet" }, sortOrder: 2 },
      { slug: "pecivo", name: { cs: "Pečivo" }, sortOrder: 1 },
    ])
    .returning();
  await db.insert(products).values([
    {
      categoryId: sladke.id,
      slug: "kolac",
      name: { cs: "Makový koláč", en: "Poppy seed tart" },
      description: { cs: "Koláč s mákem.", en: "A tart with poppy seeds." },
      priceMinor: 3500,
      photo: "/products/kolac.webp",
      sortOrder: 1,
      searchDescriptors: { cs: ["koláč s mákem"], en: ["poppy seed cake"] },
    },
    { categoryId: pecivo.id, slug: "rohlik", name: { cs: "Rohlík" }, description: { cs: "Půlměsíc." }, priceMinor: 450, sortOrder: 2 },
    { categoryId: pecivo.id, slug: "houska", name: { cs: "Houska" }, description: { cs: "Kulatá." }, priceMinor: 600, sortOrder: 1 },
  ]);
});

describe("loadAssistantCatalog", () => {
  it("gives every Product in menu order", async () => {
    const catalog = await loadAssistantCatalog(db);
    expect(catalog.map((p) => p.name.cs)).toEqual(["Houska", "Rohlík", "Makový koláč"]);
  });

  it("keeps the texts of every language, the price and the photo", async () => {
    const [, , kolac] = await loadAssistantCatalog(db);
    expect(kolac).toMatchObject({
      category: { cs: "Sladké", en: "Sweet" },
      name: { cs: "Makový koláč", en: "Poppy seed tart" },
      description: { cs: "Koláč s mákem.", en: "A tart with poppy seeds." },
      searchDescriptors: { cs: ["koláč s mákem"], en: ["poppy seed cake"] },
      priceMinor: 3500,
      photo: "/products/kolac.webp",
    });
  });

  it("gives empty descriptors and no photo for a Product without them", async () => {
    const [houska] = await loadAssistantCatalog(db);
    expect(houska.searchDescriptors).toEqual({});
    expect(houska.photo).toBeNull();
  });
});
