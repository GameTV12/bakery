import path from "node:path";
import { and, count, eq, ne } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX } from "@/catalog/fields";
import { LOCALES } from "@/i18n/locale";
import { NO_IDENTITY } from "@/identity/identity";
import { createAuth } from "@/lib/auth";
import { suggestions } from "@/end-of-day/service";
import { shoppingList } from "@/recipes/service";
import { runFor } from "@/lib/availability";
import { pragueDate, pragueTime, resetClock, setNow } from "@/lib/clock";
import { syncPaymentState } from "@/payments/service";
import { E2E_FIXED_NOW } from "../../tests/support/database";
import { loadAvailabilityInput } from "./availability";
import { getDb } from "./client";
import { DEMO_RESERVATIONS } from "./demo-data";
import * as schema from "./schema";
import { DEMO_BAKER, DEMO_OWNER, seedDemo } from "./seed";

const db = getDb();

afterEach(resetClock);

async function seedAt(instant: string, options?: { storyOnly?: boolean }) {
  setNow(instant);
  await seedDemo(db, options);
  resetClock();
}

// Own calendar helpers, so the tests do not share code with the seed.
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
function isoWeekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
}

async function loadProducts() {
  const rows = await db
    .select({ product: schema.products, category: schema.categories })
    .from(schema.products)
    .innerJoin(schema.categories, eq(schema.products.categoryId, schema.categories.id));
  return rows.map((r) => ({ ...r.product, categorySlug: r.category.slug, categoryName: r.category.name.cs }));
}

describe("the demo catalog", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("has about 40 Products with Czech names, descriptions and positive prices", async () => {
    const products = await loadProducts();
    expect(products.length).toBeGreaterThanOrEqual(38);
    expect(products.length).toBeLessThanOrEqual(45);
    for (const p of products) {
      expect(p.name.cs.trim(), p.slug).not.toBe("");
      expect(p.description.cs.trim(), p.slug).not.toBe("");
      expect(p.priceMinor, p.slug).toBeGreaterThan(0);
      expect(p.slug, p.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    expect(new Set(products.map((p) => p.name.cs)).size).toBe(products.length);
  });

  it("has five non-empty categories", async () => {
    const products = await loadProducts();
    const categories = await db.select().from(schema.categories);
    expect(categories.map((c) => c.name.cs).sort()).toEqual(
      ["Chleby", "Dorty", "Pečivo", "Slané pečivo", "Sladké pečivo"].sort(),
    );
    for (const category of categories) {
      expect(products.filter((p) => p.categoryId === category.id).length, category.slug).toBeGreaterThan(0);
    }
  });

  it("prices a Rohlík at 4,50 Kč and a Žitný chléb at 79 Kč", async () => {
    const products = await loadProducts();
    expect(products.find((p) => p.name.cs === "Rohlík")?.priceMinor).toBe(450);
    expect(products.find((p) => p.name.cs === "Žitný chléb")?.priceMinor).toBe(7900);
  });

  it("has the Products that later tickets and tests rely on", async () => {
    const products = await loadProducts();
    const names = products.map((p) => p.name.cs);
    for (const name of [
      "Houska",
      "Máslový croissant",
      "Vánočka",
      "Makový koláč",
      "Tvarohový koláč",
      "Bramborová bulka",
      "Ečpočmak",
    ]) {
      expect(names, name).toContain(name);
    }
    for (const slug of [
      "zitny-chleb",
      "psenicno-zitny-chleb",
      "spaldovy-bochnik",
      "rohlik",
      "houska",
      "maslovy-croissant",
      "tvarohovy-kolac",
      "makovy-kolac",
    ]) {
      expect(products.map((p) => p.slug), slug).toContain(slug);
    }
    for (const slug of ["chleby", "pecivo", "sladke"]) {
      expect(products.map((p) => p.categorySlug), slug).toContain(slug);
    }
  });

  it("describes the triangular bun with meat and a hole so the assistant can find it", async () => {
    const bun = (await loadProducts()).find((p) => p.name.cs === "Ečpočmak");
    expect(bun?.description.cs).toMatch(/trojúhelník/i);
    expect(bun?.description.cs).toMatch(/mas/i);
    expect(bun?.description.cs).toMatch(/dír/i);
  });
});

describe("the translations of the demo catalog", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("gives every category a name in all five languages", async () => {
    const categories = await db.select().from(schema.categories);
    expect(categories).toHaveLength(5);
    for (const category of categories) {
      for (const locale of LOCALES) {
        expect(category.name[locale]?.trim() ?? "", `${category.slug} ${locale}`).not.toBe("");
      }
    }
  });

  it("gives English category names that are not each other's duplicate or part of each other", async () => {
    const names = (await db.select().from(schema.categories)).map((c) => c.name.en!.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const a of names) {
      for (const b of names.filter((other) => other !== a)) expect(a, `${a} / ${b}`).not.toContain(b);
    }
  });

  it("gives every Product a name and a description in all five languages, within the limits", async () => {
    const products = await loadProducts();
    expect(products.length).toBeGreaterThanOrEqual(38);
    for (const p of products) {
      for (const locale of LOCALES) {
        const name = p.name[locale] ?? "";
        const description = p.description[locale] ?? "";
        expect(name.trim(), `${p.slug} ${locale} name`).not.toBe("");
        expect(description.trim(), `${p.slug} ${locale} description`).not.toBe("");
        expect(name.length, `${p.slug} ${locale} name`).toBeLessThanOrEqual(PRODUCT_NAME_MAX);
        expect(description.length, `${p.slug} ${locale} description`).toBeLessThanOrEqual(PRODUCT_DESCRIPTION_MAX);
        expect(name, `${p.slug} ${locale} name`).toBe(name.trim());
        expect(description, `${p.slug} ${locale} description`).toBe(description.trim());
      }
    }
  });

  it("is a real translation: no description is the Czech text, and no two Products share a name in any language", async () => {
    const products = await loadProducts();
    for (const locale of LOCALES) {
      const names = products.map((p) => p.name[locale]!.toLowerCase());
      expect(new Set(names).size, `names in ${locale}`).toBe(names.length);
    }
    for (const p of products) {
      for (const locale of LOCALES.filter((l) => l !== "cs")) {
        expect(p.description[locale], `${p.slug} ${locale}`).not.toBe(p.description.cs);
      }
    }
  });

  it("writes the Ukrainian and Russian names in Cyrillic", async () => {
    for (const p of await loadProducts()) {
      expect(p.name.uk, `${p.slug} uk`).toMatch(/\p{Script=Cyrillic}/u);
      expect(p.name.ru, `${p.slug} ru`).toMatch(/\p{Script=Cyrillic}/u);
    }
  });

  it("has the English names of the Products that tests and the menu rely on", async () => {
    const byName = new Map((await loadProducts()).map((p) => [p.slug, p.name]));
    expect(byName.get("zitny-chleb")?.en).toBe("Rye bread");
    expect(byName.get("rohlik")?.en).toBe("Rohlík (crescent roll)");
    expect(byName.get("makovy-kolac")?.en).toBe("Poppy seed kolache");
  });

  it("puts a translation the owner changed back on a reseed", async () => {
    const [rohlik] = await db.select().from(schema.products).where(eq(schema.products.slug, "rohlik"));
    await db
      .update(schema.products)
      .set({ name: { ...rohlik.name, en: "Changed" }, description: { ...rohlik.description, vi: "" } })
      .where(eq(schema.products.id, rohlik.id));

    await seedAt(E2E_FIXED_NOW);

    const [again] = await db.select().from(schema.products).where(eq(schema.products.slug, "rohlik"));
    expect(again.name).toEqual(rohlik.name);
    expect(again.description).toEqual(rohlik.description);
  });
});

describe("the Product photos", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("links every Product to its photo by slug, and the file ships with the app as an 800x600 WebP", async () => {
    const products = await loadProducts();
    expect(products.length).toBeGreaterThan(0);
    for (const p of products) {
      expect(p.photo, p.slug).toBe(`/products/${p.slug}.webp`);
      const file = path.join(process.cwd(), "public", "products", `${p.slug}.webp`);
      const meta = await sharp(file).metadata();
      expect(meta.format, p.slug).toBe("webp");
      expect([meta.width, meta.height], p.slug).toEqual([800, 600]);
    }
  });

  it("deletes every uploaded photo on a reseed, and a demo Product with an upload gets its stock photo back", async () => {
    const [{ id }] = await db.insert(schema.productPhotos).values({ data: Buffer.from("webp"), width: 800, height: 600 }).returning();
    await db.insert(schema.productPhotos).values({ data: Buffer.from("webp"), width: 800, height: 600 });
    await db.update(schema.products).set({ photo: `/photos/${id}.webp` }).where(eq(schema.products.slug, "rohlik"));

    await seedAt(E2E_FIXED_NOW);

    expect(await db.select().from(schema.productPhotos)).toEqual([]);
    const [rohlik] = await db.select().from(schema.products).where(eq(schema.products.slug, "rohlik"));
    expect(rohlik.photo).toBe("/products/rohlik.webp");
  });
});

describe("the Standard Schedule", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("gives every Product at least one valid Bake Run", async () => {
    const products = await loadProducts();
    const entries = await db.select().from(schema.standardSchedule);
    for (const product of products) {
      expect(entries.filter((e) => e.productId === product.id).length, product.slug).toBeGreaterThan(0);
    }
    for (const entry of entries) {
      expect(entry.weekdays.length).toBeGreaterThan(0);
      expect(new Set(entry.weekdays).size).toBe(entry.weekdays.length);
      for (const weekday of entry.weekdays) {
        expect(weekday).toBeGreaterThanOrEqual(1);
        expect(weekday).toBeLessThanOrEqual(7);
      }
      expect(entry.ovenTime).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
      expect(entry.cutoffHours).toBeGreaterThan(0);
      expect(entry.counterStock).toBeGreaterThanOrEqual(0);
    }
  });

  it("gives Products that are not made to order some Counter Stock", async () => {
    const products = await loadProducts();
    const entries = await db.select().from(schema.standardSchedule);
    for (const product of products.filter((p) => !p.madeToOrder)) {
      for (const entry of entries.filter((e) => e.productId === product.id)) {
        expect(entry.counterStock, product.slug).toBeGreaterThan(0);
      }
    }
  });

  it("makes every cake to order: no Counter Stock and a Cutoff days ahead", async () => {
    const products = await loadProducts();
    const entries = await db.select().from(schema.standardSchedule);
    const cakes = products.filter((p) => p.categorySlug === "dorty");
    expect(cakes.length).toBeGreaterThan(0);
    for (const cake of cakes) expect(cake.madeToOrder, cake.slug).toBe(true);
    for (const product of products.filter((p) => p.madeToOrder)) {
      for (const entry of entries.filter((e) => e.productId === product.id)) {
        expect(entry.counterStock, product.slug).toBe(0);
        expect(entry.cutoffHours, product.slug).toBeGreaterThanOrEqual(24);
      }
    }
  });

  it("bakes Rohlíky at 14:30 with 60 Counter Stock and a 2 h Cutoff", async () => {
    const rohlik = (await loadProducts()).find((p) => p.slug === "rohlik");
    const entries = await db
      .select()
      .from(schema.standardSchedule)
      .where(eq(schema.standardSchedule.productId, rohlik!.id));
    const afternoon = entries.find((e) => e.ovenTime === "14:30");
    expect(afternoon?.counterStock).toBe(60);
    expect(afternoon?.cutoffHours).toBe(2);
    expect(entries.find((e) => e.ovenTime === "06:00")?.counterStock).toBe(120);
  });
});

describe("the ADR 0001 example", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("reserves 3 + 5 Rohlíky from today's 14:30 run, and nothing else", async () => {
    const [rohlik] = await db.select().from(schema.products).where(eq(schema.products.slug, "rohlik"));
    const rows = await db
      .select({
        pickupTime: schema.reservations.pickupTime,
        quantity: schema.reservationItems.quantity,
        status: schema.reservations.status,
      })
      .from(schema.reservationItems)
      .innerJoin(schema.reservations, eq(schema.reservationItems.reservationId, schema.reservations.id))
      .where(
        and(
          eq(schema.reservationItems.productId, rohlik.id),
          eq(schema.reservationItems.bakeDate, pragueDate(new Date(E2E_FIXED_NOW))),
          eq(schema.reservationItems.ovenTime, "14:30"),
        ),
      );
    expect(rows.map((r) => [r.pickupTime, r.quantity, r.status]).sort()).toEqual([
      ["15:30", 3, "confirmed"],
      ["15:45", 5, "confirmed"],
    ]);
  });
});

describe("opening hours", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("are 09:00 to 21:00", async () => {
    const rows = await db.select().from(schema.settings);
    expect(rows).toHaveLength(1);
    expect(rows[0].opensAt).toBe("09:00");
    expect(rows[0].closesAt).toBe("21:00");
  });

  it("set the after-Cutoff share to 50%, and a reseed resets it", async () => {
    await db.update(schema.settings).set({ afterCutoffSharePercent: 10 });
    await seedAt(E2E_FIXED_NOW);
    const rows = await db.select().from(schema.settings);
    expect(rows[0].afterCutoffSharePercent).toBe(50);
  });
});

describe("the limits", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("are 500 Kč and 10 pieces for new Customers, 1,000 Kč for Regulars, 2 No-shows in 90 days and 2,500 Kč prepaid", async () => {
    const [row] = await db.select().from(schema.settings);
    expect(row).toMatchObject({
      newCustomerTotalMinor: 50_000,
      newCustomerPiecesPerProduct: 10,
      regularTotalMinor: 100_000,
      noShowLimit: 2,
      noShowDays: 90,
      prepaidTotalMinor: 250_000,
    });
  });

  it("are reset by a reseed", async () => {
    await db.update(schema.settings).set({ newCustomerTotalMinor: 1, regularTotalMinor: 2, prepaidTotalMinor: 3, noShowLimit: 9, noShowDays: 9, newCustomerPiecesPerProduct: 9 });
    await seedAt(E2E_FIXED_NOW);
    const [row] = await db.select().from(schema.settings);
    expect(row).toMatchObject({
      newCustomerTotalMinor: 50_000,
      newCustomerPiecesPerProduct: 10,
      regularTotalMinor: 100_000,
      noShowLimit: 2,
      noShowDays: 90,
      prepaidTotalMinor: 250_000,
    });
  });
});

describe("the search descriptors of the demo", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("gives every Product 5 or more descriptors in each of the five languages, within the limits, with no duplicates", async () => {
    const all = await loadProducts();
    expect(all.length).toBeGreaterThanOrEqual(38);
    for (const p of all) {
      for (const locale of ["cs", "en", "vi", "uk", "ru"] as const) {
        const list = p.searchDescriptors?.[locale] ?? [];
        expect(list.length, `${p.slug} ${locale}`).toBeGreaterThanOrEqual(5);
        expect(list.length, `${p.slug} ${locale}`).toBeLessThanOrEqual(12);
        expect(new Set(list.map((d) => d.toLowerCase())).size, `${p.slug} ${locale} has duplicates`).toBe(list.length);
        for (const d of list) {
          expect(d, `${p.slug} ${locale}`).toBe(d.trim());
          expect(d.length, `${p.slug} ${locale}: ${d}`).toBeGreaterThanOrEqual(1);
          expect(d.length, `${p.slug} ${locale}: ${d}`).toBeLessThanOrEqual(80);
        }
      }
    }
  });

  it("has the words the assistant is known by for the poppy seed cake and the triangular bun", async () => {
    const all = await loadProducts();
    expect(all.find((p) => p.slug === "makovy-kolac")?.searchDescriptors?.cs).toContain("koláč s mákem");
    const bun = all.find((p) => p.slug === "ecpocmak")?.searchDescriptors;
    expect(bun?.cs?.join(" ")).toMatch(/trojúhelník/);
    expect(bun?.cs?.join(" ")).toMatch(/dír/);
    expect(bun?.ru?.join(" ")).toMatch(/треугольн/);
  });
});

describe("what the owner changed in the catalog settings", () => {
  it("loses the days' own numbers and puts the demo's search descriptors back on a reseed", async () => {
    await seedAt(E2E_FIXED_NOW);
    const [rohlik] = await db.select().from(schema.products).where(eq(schema.products.slug, "rohlik"));
    const demoDescriptors = rohlik.searchDescriptors;
    await db.insert(schema.bakeRunOverrides).values({ productId: rohlik.id, bakeDate: "2026-12-02", ovenTime: "14:30", counterStock: 5, cutoffHours: null });
    await db.update(schema.products).set({ searchDescriptors: { cs: ["kolíček"] } }).where(eq(schema.products.id, rohlik.id));

    await seedAt(E2E_FIXED_NOW);

    expect(await db.select().from(schema.bakeRunOverrides)).toEqual([]);
    const [again] = await db.select().from(schema.products).where(eq(schema.products.slug, "rohlik"));
    expect(again.searchDescriptors).toEqual(demoDescriptors);
    expect(again.searchDescriptors?.cs).toContain("rohlík");
  });
});

describe.each([
  ["the e2e instant", E2E_FIXED_NOW],
  ["the evening before a clock change", "2027-03-27T20:00:00+01:00"],
  ["just before midnight in winter", "2026-12-01T23:59:00+01:00"],
  ["the morning the clocks went back", "2026-10-25T05:30:00+01:00"],
  ["the first minute of a summer day", "2027-07-15T00:01:00+02:00"],
])("demo Reservations seeded at %s", (_label, instant) => {
  const at = new Date(instant);
  const today = pragueDate(at);
  const timeNow = pragueTime(at);

  type Row = {
    reservation: typeof schema.reservations.$inferSelect;
    items: (typeof schema.reservationItems.$inferSelect)[];
  };
  let rows: Row[];
  let products: Awaited<ReturnType<typeof loadProducts>>;
  let schedule: (typeof schema.standardSchedule.$inferSelect)[];

  beforeAll(async () => {
    await seedAt(instant);
    const reservations = await db.select().from(schema.reservations);
    const items = await db.select().from(schema.reservationItems);
    rows = reservations.map((reservation) => ({
      reservation,
      items: items.filter((i) => i.reservationId === reservation.id),
    }));
    products = await loadProducts();
    schedule = await db.select().from(schema.standardSchedule);
  });

  const byDay = () => {
    const days = new Map<string, Row[]>();
    for (let offset = -7; offset <= 13; offset++) days.set(addDays(today, offset), []);
    for (const row of rows) {
      const day = days.get(row.reservation.pickupDate);
      if (!day) throw new Error(`A Reservation outside the window: ${row.reservation.pickupDate}`);
      day.push(row);
    }
    return days;
  };

  it("fills every day from 7 days back to 13 days ahead with 6 to 12 Reservations in at least 4 different hours", () => {
    for (const [date, day] of byDay()) {
      expect(day.length, date).toBeGreaterThanOrEqual(6);
      expect(day.length, date).toBeLessThanOrEqual(12);
      expect(new Set(day.map((r) => r.reservation.pickupTime.slice(0, 2))).size, date).toBeGreaterThanOrEqual(4);
    }
  });

  it("keeps the story's Reservations as they are, and adds generated ones with plausible details", () => {
    const storyPhones = new Set(DEMO_RESERVATIONS.map((r) => r.phone));
    expect(rows.filter((r) => storyPhones.has(r.reservation.customerPhone))).toHaveLength(DEMO_RESERVATIONS.length);
    expect(rows.length).toBeGreaterThan(DEMO_RESERVATIONS.length);
    for (const { reservation, items } of rows) {
      expect(items.length).toBeGreaterThanOrEqual(1);
      expect(items.length).toBeLessThanOrEqual(4);
      expect(reservation.customerName.trim()).not.toBe("");
      expect(reservation.customerPhone).toMatch(/^\+420700000\d{3}$/);
      expect(reservation.pickupTime).toMatch(/^(09|1\d|20):(00|15|30|45)$/);
    }
  });

  it("gives every generated Customer a phone number of their own, from +420 700 000 131 up", () => {
    const generated = rows.filter((r) => !DEMO_RESERVATIONS.some((s) => s.phone === r.reservation.customerPhone));
    const phones = generated.map((r) => r.reservation.customerPhone);
    expect(new Set(phones).size).toBe(phones.length);
    for (const phone of phones) expect(Number(phone.slice(-3))).toBeGreaterThanOrEqual(131);
  });

  it("has distinct Pickup Codes in the form R-1234", () => {
    const codes = rows.map((r) => r.reservation.pickupCode);
    for (const code of codes) expect(code).toMatch(/^R-\d{4}$/);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("has picked-up, Cancelled and No-show (confirmed) Reservations on every past day, and confirmed, pending and Cancelled ones on every future day", () => {
    for (const [date, day] of byDay()) {
      const statuses = new Set(day.map((r) => r.reservation.status));
      if (date < today) for (const s of ["picked_up", "cancelled", "confirmed"] as const) expect(statuses.has(s), `${date} ${s}`).toBe(true);
      if (date > today) for (const s of ["confirmed", "pending", "cancelled"] as const) expect(statuses.has(s), `${date} ${s}`).toBe(true);
    }
  });

  it("has a cake that is not Cancelled in every three days in a row, and a note on every generated cake", () => {
    const cakeIds = new Set(products.filter((p) => p.madeToOrder).map((p) => p.id));
    const days = [...byDay().entries()];
    const hasCake = (day: Row[]) =>
      day.some((r) => r.reservation.status !== "cancelled" && r.items.some((i) => cakeIds.has(i.productId)));
    for (let i = 0; i + 2 < days.length; i++) {
      expect(days.slice(i, i + 3).some(([, day]) => hasCake(day)), `from ${days[i][0]}`).toBe(true);
    }
    const storyPhones = new Set(DEMO_RESERVATIONS.map((r) => r.phone));
    for (const { reservation, items } of rows) {
      if (storyPhones.has(reservation.customerPhone) || !items.some((i) => cakeIds.has(i.productId))) continue;
      expect(reservation.note, reservation.pickupCode).toBeTruthy();
    }
  });

  it("fits every Bake Run, by the availability rules of the website: none holds more than its Counter Stock, and a cake is made before its Cutoff", async () => {
    const allItems = await db
      .select({
        productId: schema.reservationItems.productId,
        bakeDate: schema.reservationItems.bakeDate,
        ovenTime: schema.reservationItems.ovenTime,
        quantity: schema.reservationItems.quantity,
        reservedAt: schema.reservations.createdAt,
      })
      .from(schema.reservationItems)
      .innerJoin(schema.reservations, eq(schema.reservationItems.reservationId, schema.reservations.id))
      .where(ne(schema.reservations.status, "cancelled"));
    // Past days too: the loader reads from today on, and the rules need nothing else.
    const input = { ...(await loadAvailabilityInput(db, at)), reserved: allItems };
    const cakeIds = new Set(products.filter((p) => p.madeToOrder).map((p) => p.id));
    const seen = new Set<string>();
    for (const item of allItems) {
      const key = `${item.productId}|${item.bakeDate}|${item.ovenTime}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const run = runFor(input, item.productId, { date: item.bakeDate, time: item.ovenTime });
      expect(run, key).not.toBeNull();
      expect(run!.reservedAfterCutoff, key).toBe(0);
      if (!cakeIds.has(item.productId)) expect(run!.reservedBeforeCutoff, key).toBeLessThanOrEqual(run!.counterStock);
    }
    expect(seen.size).toBeGreaterThan(50);
  });

  it("pays some Reservations by bank transfer, as the desk's simulation does, refunds one or two Cancelled ones, and pays none by card", async () => {
    const paymentRows = await db.select().from(schema.payments);
    expect(paymentRows.length).toBeGreaterThanOrEqual(5);
    expect(paymentRows.every((p) => p.method === "bank_transfer")).toBe(true);
    const movements = await db.select().from(schema.bankMovements);
    const refunded = paymentRows.filter((p) => p.refundedAt !== null);
    expect(refunded.length).toBeGreaterThanOrEqual(1);
    expect(refunded.length).toBeLessThanOrEqual(2);

    for (const payment of paymentRows) {
      const row = rows.find((r) => r.reservation.id === payment.reservationId)!;
      const label = row.reservation.pickupCode;
      expect(payment.externalId, label).toBe(`DEMO-${payment.reservationId}`);
      expect(payment.paymentIntentId, label).toBeNull();
      expect(payment.amountMinor, label).toBe(row.items.reduce((sum, i) => sum + i.quantity * i.unitPriceMinor, 0));
      expect(payment.paidAt.getTime(), label).toBeGreaterThanOrEqual(row.reservation.createdAt.getTime());
      expect(payment.paidAt.getTime(), label).toBeLessThanOrEqual(at.getTime());
      const movement = movements.find((m) => m.movementId === payment.externalId);
      expect(movement, label).toMatchObject({ reservationId: payment.reservationId, amountMinor: payment.amountMinor, currency: "CZK" });
      expect(movement!.variableSymbol, label).toBe(String(payment.reservationId));
      if (payment.refundedAt) {
        expect(row.reservation.status, label).toBe("cancelled");
        expect(payment.refundDue, label).toBe(true);
        expect(payment.refundId, label).toBeNull();
        expect(payment.refundedAt.getTime(), label).toBeGreaterThanOrEqual(row.reservation.cancelledAt!.getTime());
        expect(payment.refundedAt.getTime(), label).toBeLessThanOrEqual(at.getTime());
      } else {
        expect(["confirmed", "picked_up"], label).toContain(row.reservation.status);
        expect(payment.refundDue, label).toBe(false);
        // A paid Reservation is not a No-show.
        expect(row.reservation.status === "confirmed" && row.reservation.pickupDate < today, label).toBe(false);
      }
    }
  });

  it("sets payment_state as syncPaymentState does for the payments", async () => {
    const paid = new Set((await db.select().from(schema.payments)).map((p) => p.reservationId));
    const states = new Map(
      (await db.select({ id: schema.reservations.id, state: schema.reservations.paymentState }).from(schema.reservations)).map((r) => [r.id, r.state]),
    );
    expect(new Set(states.values())).toEqual(new Set(["unpaid", "paid", "refunded"]));
    for (const [id, state] of states) if (!paid.has(id)) expect(state).toBe("unpaid");
    await db.transaction(async (tx) => {
      for (const id of states.keys()) await syncPaymentState(tx, id);
    });
    const after = await db.select({ id: schema.reservations.id, state: schema.reservations.paymentState }).from(schema.reservations);
    for (const row of after) expect(row.state, String(row.id)).toBe(states.get(row.id));
  });

  it("has confirmed, pending and cancelled Reservations today, and uses every channel", () => {
    const todays = rows.filter((r) => r.reservation.pickupDate === today).map((r) => r.reservation.status);
    for (const status of ["confirmed", "pending", "cancelled"] as const) {
      expect(todays, status).toContain(status);
    }
    expect(new Set(rows.map((r) => r.reservation.channel))).toEqual(new Set(["web", "phone"]));
  });

  it("only marks a Reservation picked up when its pickup time has passed", () => {
    for (const { reservation } of rows.filter((r) => r.reservation.status === "picked_up")) {
      const past =
        reservation.pickupDate < today ||
        (reservation.pickupDate === today && reservation.pickupTime <= timeNow);
      expect(past, reservation.pickupCode).toBe(true);
    }
  });

  it("has no pending Reservation on a past day, and each pending one is over the Guest limit", () => {
    for (const { reservation, items } of rows.filter((r) => r.reservation.status === "pending")) {
      expect(reservation.pickupDate >= today, reservation.pickupCode).toBe(true);
      const total = items.reduce((sum, i) => sum + i.quantity * i.unitPriceMinor, 0);
      const bigQuantity = items.some((i) => i.quantity > 10);
      expect(total > 50000 || bigQuantity, reservation.pickupCode).toBe(true);
    }
  });

  it("was made in the past, and cancelled exactly when it is cancelled", () => {
    for (const { reservation } of rows) {
      expect(reservation.createdAt.getTime(), reservation.pickupCode).toBeLessThanOrEqual(at.getTime());
      if (reservation.status === "cancelled") {
        expect(reservation.cancelledAt, reservation.pickupCode).not.toBeNull();
        expect(reservation.cancelledAt!.getTime()).toBeGreaterThanOrEqual(reservation.createdAt.getTime());
        expect(reservation.cancelledAt!.getTime()).toBeLessThanOrEqual(at.getTime());
      } else {
        expect(reservation.cancelledAt, reservation.pickupCode).toBeNull();
      }
    }
  });

  it("was made before the Cutoff of every Bake Run it takes from", () => {
    for (const { reservation, items } of rows) {
      for (const item of items) {
        const entry = schedule.find(
          (e) =>
            e.productId === item.productId &&
            e.ovenTime === item.ovenTime &&
            e.weekdays.includes(isoWeekday(item.bakeDate)),
        );
        expect(entry, `${reservation.pickupCode} run`).toBeDefined();
        // Prague is never ahead of +02:00, so this bound needs no time-zone maths.
        const ovenAtLatest = Date.parse(`${item.bakeDate}T${item.ovenTime}:00+02:00`);
        expect(reservation.createdAt.getTime(), reservation.pickupCode).toBeLessThanOrEqual(
          ovenAtLatest - entry!.cutoffHours * 3600 * 1000,
        );
      }
    }
  });

  it("takes each item from the latest Bake Run of its Product on the pickup day at or before the pickup time", () => {
    for (const { reservation, items } of rows) {
      for (const item of items) {
        const label = `${reservation.pickupCode} ${item.productId}`;
        expect(item.bakeDate, label).toBe(reservation.pickupDate);
        const weekday = isoWeekday(reservation.pickupDate);
        const runs = schedule.filter((e) => e.productId === item.productId && e.weekdays.includes(weekday));
        const before = runs.filter((e) => e.ovenTime <= reservation.pickupTime);
        expect(before.length, label).toBeGreaterThan(0);
        expect(item.ovenTime, label).toBe(before.map((e) => e.ovenTime).sort().at(-1));
      }
    }
  });

  it("charges the Product's price and has positive quantities", () => {
    for (const { items } of rows) {
      expect(new Set(items.map((i) => i.productId)).size).toBe(items.length);
      for (const item of items) {
        expect(item.quantity).toBeGreaterThan(0);
        expect(item.unitPriceMinor).toBe(products.find((p) => p.id === item.productId)?.priceMinor);
      }
    }
  });
});

describe.each([
  ["the e2e instant", E2E_FIXED_NOW],
  ["the evening before a clock change", "2027-03-27T20:00:00+01:00"],
  ["just before midnight in winter", "2026-12-01T23:59:00+01:00"],
  ["the morning the clocks went back", "2026-10-25T05:30:00+01:00"],
  ["the first minute of a summer day", "2027-07-15T00:01:00+02:00"],
])("the demo history of Run Results seeded at %s", (_label, instant) => {
  const today = pragueDate(new Date(instant));
  let results: (typeof schema.runResults.$inferSelect)[];
  let schedule: (typeof schema.standardSchedule.$inferSelect)[];
  let products: Awaited<ReturnType<typeof loadProducts>>;

  beforeAll(async () => {
    await seedAt(instant);
    results = await db.select().from(schema.runResults);
    schedule = await db.select().from(schema.standardSchedule);
    products = await loadProducts();
  });

  it("covers the 56 days before today, none of today or later", () => {
    const dates = [...new Set(results.map((r) => r.bakeDate))].sort();
    expect(dates).toHaveLength(56);
    expect(dates[0]).toBe(addDays(today, -56));
    expect(dates.at(-1)).toBe(addDays(today, -1));
  });

  it("has a valid row for every run that a Product baked ahead has on each of those days, and none for a cake", () => {
    const bakedAhead = products.filter((p) => !p.madeToOrder);
    const expected = [];
    for (let back = 56; back >= 1; back--) {
      const date = addDays(today, -back);
      for (const p of bakedAhead) {
        for (const run of schedule.filter((s) => s.productId === p.id && s.counterStock > 0 && s.weekdays.includes(isoWeekday(date)))) {
          expected.push(`${p.id} ${date} ${run.ovenTime} ${run.counterStock}`);
        }
      }
    }
    expect(results.map((r) => `${r.productId} ${r.bakeDate} ${r.ovenTime} ${r.counterPieces}`).sort()).toEqual(expected.sort());
    expect(results.every((r) => r.counterStock === r.counterPieces)).toBe(true);
  });

  it("makes a reseed give the same rows", async () => {
    const before = results.map((r) => JSON.stringify(r)).sort();
    await seedAt(instant);
    expect((await db.select().from(schema.runResults)).map((r) => JSON.stringify(r)).sort()).toEqual(before);
  });

  it("makes tomorrow's suggestion higher than the current number for the 06:00 Rohlíky and lower for the 06:00 Housky", async () => {
    setNow(instant);
    const tomorrow = await suggestions(db, addDays(today, 1), "cs");
    const rohlik = tomorrow.find((r) => r.name === "Rohlík" && r.ovenTime === "06:00")!;
    const houska = tomorrow.find((r) => r.name === "Houska" && r.ovenTime === "06:00")!;
    expect(rohlik.history).toHaveLength(4);
    expect(rohlik.suggestion).toBeGreaterThan(rohlik.counterStock);
    expect(houska.suggestion).not.toBeNull();
    expect(houska.suggestion!).toBeLessThan(houska.counterStock);
  });
});

describe("the seed over time", () => {
  it("keeps 6 to 12 Reservations on every day of the window whatever day and time it runs", async () => {
    for (const instant of [E2E_FIXED_NOW, "2027-03-27T20:00:00+01:00", "2027-07-15T05:30:00+02:00"]) {
      await seedAt(instant);
      const today = pragueDate(new Date(instant));
      const counts = new Map<string, number>();
      for (const r of await db.select({ date: schema.reservations.pickupDate }).from(schema.reservations)) {
        counts.set(r.date, (counts.get(r.date) ?? 0) + 1);
      }
      expect([...counts.keys()].sort()).toEqual(Array.from({ length: 21 }, (_, i) => addDays(today, i - 7)));
      for (const [date, n] of counts) {
        expect(n, `${instant} ${date}`).toBeGreaterThanOrEqual(6);
        expect(n, `${instant} ${date}`).toBeLessThanOrEqual(12);
      }
    }
  });

  it("gives the same Reservations when it runs twice on the same day", async () => {
    const snapshot = async () => {
      const reservations = await db.select().from(schema.reservations);
      const items = await db.select().from(schema.reservationItems);
      const payments = await db.select().from(schema.payments);
      const byId = new Map(reservations.map((r) => [r.id, r.pickupCode]));
      return {
        // The ids and the access tokens are new every time; everything else is the same.
        reservations: reservations.map((r) => JSON.stringify({ ...r, id: 0, accessToken: "" })).sort(),
        items: items.map((i) => JSON.stringify({ ...i, id: 0, reservationId: byId.get(i.reservationId) })).sort(),
        payments: payments.map((p) => JSON.stringify({ ...p, id: 0, externalId: "", reservationId: byId.get(p.reservationId) })).sort(),
      };
    };
    await seedAt(E2E_FIXED_NOW);
    const first = await snapshot();
    await seedAt(E2E_FIXED_NOW);
    expect(await snapshot()).toEqual(first);
    expect(first.reservations.length).toBeGreaterThan(100);
  });
});

describe("the story-only seed (what the e2e tests see)", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW, { storyOnly: true }));

  it("holds exactly the story's Reservations, with no payments", async () => {
    const rows = await db.select().from(schema.reservations);
    expect(rows).toHaveLength(DEMO_RESERVATIONS.length);
    expect(rows.map((r) => r.customerPhone).sort()).toEqual(DEMO_RESERVATIONS.map((r) => r.phone).sort());
    expect(await db.select().from(schema.payments)).toEqual([]);
    expect(await db.select().from(schema.bankMovements)).toEqual([]);
    expect(rows.every((r) => r.paymentState === "unpaid")).toBe(true);
    const days = rows.map((r) => r.pickupDate).sort();
    expect(days[0]).toBe(addDays("2026-12-01", -3));
    expect(days.at(-1)).toBe(addDays("2026-12-01", 7));
  });

  it("keeps Karolína as the one pending Reservation of today, and the two 14:30 Rohlík Reservations of ADR 0001", async () => {
    const pending = await db
      .select({ name: schema.reservations.customerName })
      .from(schema.reservations)
      .where(and(eq(schema.reservations.pickupDate, "2026-12-01"), eq(schema.reservations.status, "pending")));
    expect(pending).toEqual([{ name: "Karolína Němcová" }]);
    const [{ n }] = await db
      .select({ n: count() })
      .from(schema.reservationItems)
      .where(and(eq(schema.reservationItems.bakeDate, "2026-12-01"), eq(schema.reservationItems.ovenTime, "14:30")));
    expect(n).toBe(2);
  });

  it("is still the story after a full seed has been there", async () => {
    await seedAt(E2E_FIXED_NOW);
    expect((await db.select({ n: count() }).from(schema.reservations))[0].n).toBeGreaterThan(DEMO_RESERVATIONS.length);
    await seedAt(E2E_FIXED_NOW, { storyOnly: true });
    expect((await db.select({ n: count() }).from(schema.reservations))[0].n).toBe(DEMO_RESERVATIONS.length);
    expect(await db.select().from(schema.payments)).toEqual([]);
  });
});

describe("running the seed again", () => {
  const touched = [
    schema.categories,
    schema.products,
    schema.standardSchedule,
    schema.settings,
    schema.reservations,
    schema.reservationItems,
    schema.user,
    schema.account,
  ];

  async function rowCounts() {
    return Promise.all(touched.map(async (table) => (await db.select({ n: count() }).from(table))[0].n));
  }

  it("leaves the same row counts, the same Product IDs and no duplicate Pickup Codes", async () => {
    await seedAt(E2E_FIXED_NOW);
    const counts = await rowCounts();
    const ids = (await db.select({ id: schema.products.id, slug: schema.products.slug }).from(schema.products))
      .map((p) => `${p.slug}:${p.id}`)
      .sort();

    await seedAt(E2E_FIXED_NOW);
    expect(await rowCounts()).toEqual(counts);
    expect(
      (await db.select({ id: schema.products.id, slug: schema.products.slug }).from(schema.products))
        .map((p) => `${p.slug}:${p.id}`)
        .sort(),
    ).toEqual(ids);
    const codes = (await db.select({ code: schema.reservations.pickupCode }).from(schema.reservations)).map(
      (r) => r.code,
    );
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("removes a stray Product, category and Reservation but keeps other users", async () => {
    await seedAt(E2E_FIXED_NOW);
    const [category] = await db
      .insert(schema.categories)
      .values({ slug: "stray-category", name: { cs: "Zbloudilá" } })
      .returning();
    const [product] = await db
      .insert(schema.products)
      .values({
        slug: "stray-product",
        categoryId: category.id,
        name: { cs: "Zbloudilý" },
        description: { cs: "Nepatří do dema." },
        priceMinor: 100,
      })
      .returning();
    const [reservation] = await db
      .insert(schema.reservations)
      .values({
        pickupCode: "R-0001",
        status: "confirmed",
        channel: "web",
        customerName: "Zbloudilý Host",
        customerPhone: "+420700000999",
        pickupDate: "2026-12-01",
        pickupTime: "10:00",
        createdAt: new Date(E2E_FIXED_NOW),
      })
      .returning();
    await db.insert(schema.reservationItems).values({
      reservationId: reservation.id,
      productId: product.id,
      quantity: 1,
      unitPriceMinor: 100,
      bakeDate: "2026-12-01",
      ovenTime: "06:00",
    });
    await db.insert(schema.user).values({ id: "other-user", name: "Zákazník", email: "zakaznik@example.test" });

    await seedAt(E2E_FIXED_NOW);

    expect(await db.select().from(schema.products).where(eq(schema.products.slug, "stray-product"))).toHaveLength(0);
    expect(await db.select().from(schema.categories).where(eq(schema.categories.slug, "stray-category"))).toHaveLength(0);
    expect(await db.select().from(schema.reservations).where(eq(schema.reservations.pickupCode, "R-0001"))).toHaveLength(0);
    expect(await db.select().from(schema.user).where(eq(schema.user.id, "other-user"))).toHaveLength(1);
  });
});

describe("the demo owner account", () => {
  it("exists once after two runs, with the owner role", async () => {
    await seedAt(E2E_FIXED_NOW);
    await seedAt(E2E_FIXED_NOW);
    const users = await db.select().from(schema.user).where(eq(schema.user.email, DEMO_OWNER.email));
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe("owner");
    expect(users[0].name).toBe(DEMO_OWNER.name);
    const accounts = await db.select().from(schema.account).where(eq(schema.account.userId, users[0].id));
    expect(accounts).toHaveLength(1);
    expect(accounts[0].providerId).toBe("credential");
  });

  it("can sign in with the demo password through Better Auth, and a wrong password is rejected", async () => {
    await seedAt(E2E_FIXED_NOW);
    const auth = createAuth(db, NO_IDENTITY);
    const result = await auth.api.signInEmail({
      body: { email: DEMO_OWNER.email, password: DEMO_OWNER.password },
    });
    expect(result.user.email).toBe(DEMO_OWNER.email);
    await expect(
      auth.api.signInEmail({ body: { email: DEMO_OWNER.email, password: "wrong-password" } }),
    ).rejects.toThrow();
  });

  it("cannot be created through sign-up", async () => {
    const auth = createAuth(db, NO_IDENTITY);
    await expect(
      auth.api.signUpEmail({
        body: { name: "Vetřelec", email: "vetrelec@example.test", password: "dlouhe-heslo-123" },
      }),
    ).rejects.toThrow();
    expect(await db.select().from(schema.user).where(eq(schema.user.email, "vetrelec@example.test"))).toHaveLength(0);
  });

  it("resets the password and the role on every run", async () => {
    await seedAt(E2E_FIXED_NOW);
    await db
      .update(schema.user)
      .set({ role: null })
      .where(eq(schema.user.email, DEMO_OWNER.email));
    await db
      .update(schema.account)
      .set({ password: "not-a-hash" })
      .where(eq(schema.account.providerId, "credential"));

    await seedAt(E2E_FIXED_NOW);
    const [owner] = await db.select().from(schema.user).where(eq(schema.user.email, DEMO_OWNER.email));
    expect(owner.role).toBe("owner");
    const result = await createAuth(db, NO_IDENTITY).api.signInEmail({
      body: { email: DEMO_OWNER.email, password: DEMO_OWNER.password },
    });
    expect(result.user.email).toBe(DEMO_OWNER.email);
  });
});

describe("the demo baker account", () => {
  it("exists once after two runs, with the baker role", async () => {
    await seedAt(E2E_FIXED_NOW);
    await seedAt(E2E_FIXED_NOW);
    const users = await db.select().from(schema.user).where(eq(schema.user.email, DEMO_BAKER.email));
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe("baker");
    expect(users[0].name).toBe(DEMO_BAKER.name);
    expect(await db.select().from(schema.account).where(eq(schema.account.userId, users[0].id))).toHaveLength(1);
  });

  it("can sign in with the demo password, and the owner stays the owner", async () => {
    await seedAt(E2E_FIXED_NOW);
    const result = await createAuth(db, NO_IDENTITY).api.signInEmail({
      body: { email: DEMO_BAKER.email, password: DEMO_BAKER.password },
    });
    expect(result.user.email).toBe(DEMO_BAKER.email);
    const [owner] = await db.select().from(schema.user).where(eq(schema.user.email, DEMO_OWNER.email));
    expect(owner.role).toBe("owner");
  });

  it("gets its role and password back on every run", async () => {
    await seedAt(E2E_FIXED_NOW);
    await db.update(schema.user).set({ role: "owner" }).where(eq(schema.user.email, DEMO_BAKER.email));

    await seedAt(E2E_FIXED_NOW);

    const [baker] = await db.select().from(schema.user).where(eq(schema.user.email, DEMO_BAKER.email));
    expect(baker.role).toBe("baker");
  });
});

describe("the Bake Plan visits", () => {
  it("are forgotten by the seed, so a reset demo shows no old 'new since your last visit'", async () => {
    await seedAt(E2E_FIXED_NOW);
    const [owner] = await db.select().from(schema.user).where(eq(schema.user.email, DEMO_OWNER.email));
    await db
      .insert(schema.bakePlanVisits)
      .values({ userId: owner.id, planDate: "2026-12-01", visitedAt: new Date(E2E_FIXED_NOW) });

    await seedAt(E2E_FIXED_NOW);

    expect(await db.select().from(schema.bakePlanVisits)).toEqual([]);
  });
});

describe("the bank movements", () => {
  it("are forgotten by the seed, matched or not: only the ones of the seed's own payments are left", async () => {
    await seedAt(E2E_FIXED_NOW);
    const own = (await db.select().from(schema.bankMovements)).map((m) => m.movementId).sort();
    expect(own.length).toBeGreaterThan(0);
    await db.insert(schema.bankMovements).values({
      movementId: "DEMO-0",
      amountMinor: 1000,
      currency: "CZK",
      variableSymbol: null,
      receivedAt: new Date(E2E_FIXED_NOW),
    });

    await seedAt(E2E_FIXED_NOW);

    const left = await db.select().from(schema.bankMovements);
    expect(left.some((m) => m.movementId === "DEMO-0")).toBe(false);
    expect(left.every((m) => m.reservationId !== null)).toBe(true);
    expect(left).toHaveLength(own.length);
  });
});

describe("the demo recipes", () => {
  beforeAll(() => seedAt(E2E_FIXED_NOW));

  it("give every demo Product at least three ingredients", async () => {
    const rows = await db.select().from(schema.recipeIngredients);
    const products = await db.select({ id: schema.products.id, slug: schema.products.slug }).from(schema.products);
    for (const product of products) {
      expect(rows.filter((row) => row.productId === product.id).length, product.slug).toBeGreaterThanOrEqual(3);
    }
  });

  it("make a Shopping List for the default week with no Product left out", async () => {
    setNow(E2E_FIXED_NOW);
    const list = await shoppingList(db, { from: addDays(pragueDate(new Date(E2E_FIXED_NOW)), 1), days: 7, locale: "cs" });
    resetClock();

    expect(list.lines.length).toBeGreaterThan(10);
    expect(list.withoutRecipe).toEqual([]);
    expect(list.pieces.length).toBeGreaterThan(30);
    // The flour of rohlíky and of koláče adds up into one line.
    expect(list.lines.filter((line) => line.name === "Mouka hladká" && line.unit === "g")).toHaveLength(1);
  });

  it("are put back by a reseed: what the owner changed goes", async () => {
    const [product] = await db.select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.slug, "rohlik"));
    const demo = await db.select().from(schema.recipeIngredients).where(eq(schema.recipeIngredients.productId, product.id));
    await db.delete(schema.recipeIngredients).where(eq(schema.recipeIngredients.productId, product.id));
    await db.insert(schema.recipeIngredients).values({ productId: product.id, name: "Bláto", amount: 1, unit: "g" });

    await seedAt(E2E_FIXED_NOW);

    const after = await db.select().from(schema.recipeIngredients).where(eq(schema.recipeIngredients.productId, product.id));
    expect(after.map((row) => [row.name, row.amount, row.unit])).toEqual(demo.map((row) => [row.name, row.amount, row.unit]));
  });
});
