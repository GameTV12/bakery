import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as catalogActions from "@/catalog/actions";
import { getProduct } from "@/catalog/service";
import { fakeProductTexts, PRODUCT_TEXTS } from "@/catalog/texts";
import { getDb } from "@/db/client";
import { bakeRunOverrides, categories, products, reservations, settings, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { createFakeModel, type FakeModel } from "@/lib/model";
import { overrideServices, resetServices } from "@/lib/services";
import * as scheduleActions from "@/schedule/actions";
import { dayRuns, productSchedule } from "@/schedule/service";
import * as settingsActions from "@/settings/actions";
import { loadSettings } from "@/settings/service";
import { type Catalog, insertCatalog, insertReservation } from "../../tests/support/reservation-rows";
import { bakerCookie, customerCookie, staffCookie } from "../../tests/support/staff";
import { dayStockPath, productPath } from "./paths";

// A Server Action reads the session from the request's headers. Outside a request there are none,
// so the test says which cookie the request carries.
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  headers: async () => new Headers(cookie ? { cookie } : {}),
}));
// `refresh()` only works inside a request.
vi.mock("next/cache", () => ({ refresh: () => {} }));

const db = getDb();
const TODAY = "2026-12-01"; // Tuesday
const TOMORROW = "2026-12-02";

let catalog: Catalog;
let categoryId: number;
let model: FakeModel;
let runId: number;
let owner: string;
let customer: string;
let baker: string;

/** A form as a browser sends it; a list is a field that comes several times (the weekday checkboxes). */
function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }
  return data;
}

beforeAll(async () => {
  owner = await staffCookie();
  customer = await customerCookie();
  baker = await bakerCookie();
  catalog = await insertCatalog(db);
  [{ id: categoryId }] = await db.select({ id: categories.id }).from(categories);
});

beforeEach(async () => {
  setNow(`${TODAY}T10:00:00+01:00`);
  await db.delete(reservations);
  await db.delete(bakeRunOverrides);
  await db.delete(standardSchedule);
  await db.delete(settings);
  await db.delete(products).where(eq(products.slug, "novy-vyrobek"));
  // The texts the translations form is made from.
  await db
    .update(products)
    .set({ name: { cs: "Rohlík", en: "Roll" }, description: { cs: "" } })
    .where(eq(products.id, catalog.rohlik));
  [{ id: runId }] = await db
    .insert(standardSchedule)
    .values({ productId: catalog.rohlik, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "14:30", cutoffHours: 2, counterStock: 60 })
    .returning({ id: standardSchedule.id });
  await db.insert(bakeRunOverrides).values({ productId: catalog.rohlik, bakeDate: "2026-12-03", ovenTime: "14:30", counterStock: 5, cutoffHours: null });
  model = createFakeModel({ [PRODUCT_TEXTS]: fakeProductTexts });
  overrideServices({ model });
  cookie = owner;
});

afterEach(() => {
  resetClock();
  resetServices();
});

const productForm = (over: Record<string, string | string[]> = {}) =>
  form({ name: "Nový výrobek", description: "Popis nového výrobku.", category: String(categoryId), price: "12,50", photo: "", ...over });

const translationsForm = (over: Record<string, string> = {}) =>
  form({
    id: String(catalog.rohlik),
    sourceName: "Rohlík",
    sourceDescription: "",
    en_name: "Roll",
    en_description: "A roll.",
    vi_name: "Bánh",
    vi_description: "Một.",
    uk_name: "Рогалик",
    uk_description: "Так.",
    ru_name: "Рогалик",
    ru_description: "Да.",
    ...over,
  });

const runForm = (over: Record<string, string | string[]> = {}) =>
  form({ product: String(catalog.rohlik), ovenTime: "06:00", weekday: ["1", "2", "3"], cutoffHours: "12", counterStock: "100", ...over });

const dayForm = (over: Record<string, string> = {}) =>
  form({ product: String(catalog.rohlik), date: TOMORROW, ovenTime: "14:30", counterStock: "25", ...over });

const limitsForm = (over: Record<string, string> = {}) =>
  form({
    newCustomerTotal: "600",
    newCustomerPieces: "12",
    regularTotal: "1 200",
    noShowLimit: "3",
    noShowDays: "60",
    prepaidTotal: "3000",
    afterCutoffShare: "25",
    ...over,
  });

/** THE list of every settings action, each with a form that the service would accept. */
const ACTIONS: { name: string; call: () => Promise<unknown> }[] = [
  { name: "saveProduct", call: () => catalogActions.saveProduct(null, productForm()) },
  { name: "saveProductTranslations", call: () => catalogActions.saveProductTranslations(null, translationsForm()) },
  { name: "saveRun", call: () => scheduleActions.saveRun(null, runForm()) },
  { name: "saveDayStock", call: () => scheduleActions.saveDayStock(null, dayForm()) },
  {
    name: "resetDayStock",
    call: () => scheduleActions.resetDayStock(null, dayForm({ date: "2026-12-03", counterStock: "" })),
  },
  { name: "changeLimits", call: () => settingsActions.changeLimits(null, limitsForm()) },
  // Last: it removes the run that the others work with.
  { name: "deleteRun", call: () => scheduleActions.deleteRun(null, form({ run: String(runId) })) },
];

async function rows() {
  return {
    products: await db.select().from(products),
    schedule: await db.select().from(standardSchedule),
    overrides: await db.select().from(bakeRunOverrides),
    settings: await db.select().from(settings),
  };
}

/** The error of a call that must be refused: a redirect to sign-in. */
async function refusal(call: () => Promise<unknown>): Promise<{ message: string; digest: string }> {
  try {
    await call();
  } catch (error) {
    return error as { message: string; digest: string };
  }
  throw new Error("Expected the action to be refused");
}

describe("every settings action is for the owner", () => {
  it("is listed here: the list has every exported action of the three action files", () => {
    const exported = [catalogActions, scheduleActions, settingsActions].flatMap((module) =>
      Object.entries(module)
        .filter(([, value]) => typeof value === "function")
        .map(([name]) => name),
    );
    expect(ACTIONS.map((a) => a.name).sort()).toEqual(exported.sort());
  });

  describe.each([
    ["no session", () => undefined],
    ["a Customer session (no role)", () => customer],
  ])("with %s", (_name, makeCookie) => {
    it.each(ACTIONS)("$name redirects to sign-in and changes nothing", async ({ call }) => {
      cookie = makeCookie();
      const before = await rows();

      const error = await refusal(call);

      expect(error.message).toBe("NEXT_REDIRECT");
      expect(error.digest).toContain("/staff/prihlaseni");
      expect(await rows()).toEqual(before);
      expect(model.calls).toEqual([]);
    });
  });

  it.each(ACTIONS)("$name redirects a baker to the Bake Plan and changes nothing", async ({ call }) => {
    cookie = baker;
    const before = await rows();

    const error = await refusal(call);

    expect(error.message).toBe("NEXT_REDIRECT");
    expect(error.digest).toContain(";/staff/peceni;");
    expect(await rows()).toEqual(before);
    expect(model.calls).toEqual([]);
  });

  it("lets the owner's session through every one of them", async () => {
    for (const { name, call } of ACTIONS) {
      // saveProduct without an id creates a Product and redirects to its page.
      const outcome = await call().then(
        (result) => result,
        (error: { digest?: string }) => error,
      );
      if (name === "saveProduct") expect((outcome as { digest: string }).digest).toContain("/staff/nastaveni/vyrobky/");
      else expect(outcome, name).toEqual({ ok: true });
    }
  });
});

describe("saveProduct", () => {
  it("creates a Product, translates it, and redirects to its page", async () => {
    const error = await refusal(() => catalogActions.saveProduct(null, productForm({ price: "4.5" })));

    const [created] = await db.select({ id: products.id }).from(products).where(eq(products.slug, "novy-vyrobek"));
    expect(error.digest).toContain(productPath(created.id));
    expect(await getProduct(db, created.id)).toMatchObject({
      name: "Nový výrobek",
      priceMinor: 450,
      categoryId,
      photo: null,
      madeToOrder: false,
      missing: [],
      translations: { en: { name: "Nový výrobek (en)" } },
    });
  });

  it("reads the price in Kč, the photo and the made-to-order checkbox", async () => {
    const error = await refusal(() =>
      catalogActions.saveProduct(null, productForm({ price: "1 000", photo: "/products/rohlik.webp", madeToOrder: "on" })),
    );

    const id = Number(/vyrobky\/(\d+)/.exec(error.digest)![1]);
    expect(await getProduct(db, id)).toMatchObject({ priceMinor: 100_000, photo: "/products/rohlik.webp", madeToOrder: true });
  });

  it("updates the Product with the id of the form", async () => {
    const result = await catalogActions.saveProduct(
      null,
      form({ id: String(catalog.rohlik), name: "Rohlík", description: "Popis.", category: String(categoryId), price: "5", photo: "" }),
    );

    expect(result).toEqual({ ok: true });
    expect(await getProduct(db, catalog.rohlik)).toMatchObject({ priceMinor: 500, description: "Popis." });
  });

  it("answers the codes of the wrong fields, and creates nothing", async () => {
    const result = await catalogActions.saveProduct(null, productForm({ name: " ", price: "abc", category: "x", photo: "/nope.webp" }));

    expect(result).toEqual({ ok: false, errors: ["name", "category", "price", "photo"] });
    expect(await db.select({ id: products.id }).from(products)).toHaveLength(2);
    expect(model.calls).toEqual([]);
  });

  it("answers notFound for an id that does not exist or is not a number", async () => {
    const edit = (id: string) => form({ id, name: "x", description: "y", category: String(categoryId), price: "1", photo: "" });

    expect(await catalogActions.saveProduct(null, edit("9999"))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await catalogActions.saveProduct(null, edit("abc"))).toEqual({ ok: false, errors: ["notFound"] });
  });
});

describe("saveProductTranslations", () => {
  it("stores what the owner typed", async () => {
    expect(await catalogActions.saveProductTranslations(null, translationsForm())).toEqual({ ok: true });

    expect(await getProduct(db, catalog.rohlik)).toMatchObject({
      translations: { en: { name: "Roll", description: "A roll." }, ru: { name: "Рогалик" } },
      missing: [],
    });
    expect(model.calls).toEqual([]);
  });

  it("answers the languages whose texts are too long", async () => {
    const result = await catalogActions.saveProductTranslations(null, translationsForm({ uk_name: "x".repeat(101) }));
    expect(result).toEqual({ ok: false, errors: ["uk"] });
  });

  it("answers stale when the Czech text is not the one the form was made from, and stores nothing", async () => {
    const result = await catalogActions.saveProductTranslations(null, translationsForm({ sourceName: "Starý název" }));

    expect(result).toEqual({ ok: false, errors: ["stale"] });
    expect((await getProduct(db, catalog.rohlik))!.translations.en).toEqual({ name: "Roll", description: "" });
  });

  it("answers notFound for an unknown Product", async () => {
    expect(await catalogActions.saveProductTranslations(null, translationsForm({ id: "9999" }))).toEqual({
      ok: false,
      errors: ["notFound"],
    });
  });
});

describe("saveRun", () => {
  it("adds a run to the Product of the form", async () => {
    expect(await scheduleActions.saveRun(null, runForm())).toEqual({ ok: true });

    expect((await productSchedule(db, catalog.rohlik))!.runs).toMatchObject([
      { ovenTime: "06:00", weekdays: [1, 2, 3], cutoffHours: 12, counterStock: 100 },
      { id: runId, ovenTime: "14:30" },
    ]);
  });

  it("changes the run with the id of the form, and reads 6:00 as 06:00", async () => {
    const result = await scheduleActions.saveRun(null, runForm({ run: String(runId), ovenTime: "6:00", weekday: ["6", "7"] }));

    expect(result).toEqual({ ok: true });
    expect((await productSchedule(db, catalog.rohlik))!.runs).toMatchObject([{ id: runId, ovenTime: "06:00", weekdays: [6, 7] }]);
  });

  it("answers the codes of the wrong fields", async () => {
    const result = await scheduleActions.saveRun(null, runForm({ ovenTime: "soon", weekday: [], cutoffHours: "abc", counterStock: "-1" }));
    expect(result).toEqual({ ok: false, errors: ["ovenTime", "weekdays", "cutoffHours", "counterStock"] });
  });

  it("does not take a weekday that is not a number", async () => {
    expect(await scheduleActions.saveRun(null, runForm({ weekday: ["1", "x"] }))).toEqual({ ok: false, errors: ["weekdays"] });
  });

  it("answers notFound for a run or a Product that does not exist", async () => {
    expect(await scheduleActions.saveRun(null, runForm({ run: "9999" }))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await scheduleActions.saveRun(null, runForm({ product: "9999" }))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await scheduleActions.saveRun(null, runForm({ product: "" }))).toEqual({ ok: false, errors: ["notFound"] });
  });
});

describe("deleteRun", () => {
  it("removes the run", async () => {
    expect(await scheduleActions.deleteRun(null, form({ run: String(runId) }))).toEqual({ ok: true });
    expect((await productSchedule(db, catalog.rohlik))!.runs).toEqual([]);
  });

  it("answers reserved when a Reservation holds the run, and notFound for a run that is gone", async () => {
    await insertReservation(db, catalog, { ovenTime: "14:30" });

    expect(await scheduleActions.deleteRun(null, form({ run: String(runId) }))).toEqual({ ok: false, errors: ["reserved"] });
    expect(await scheduleActions.deleteRun(null, form({ run: "9999" }))).toEqual({ ok: false, errors: ["notFound"] });
  });
});

describe("saveDayStock and resetDayStock", () => {
  const today = async () => (await dayRuns(db, TOMORROW))[0];

  it("sets the Counter Stock of one day", async () => {
    expect(await scheduleActions.saveDayStock(null, dayForm())).toEqual({ ok: true });
    expect(await today()).toMatchObject({ counterStock: 25, standard: 60, overridden: true });
  });

  it("answers the codes of a wrong day or number", async () => {
    expect(await scheduleActions.saveDayStock(null, dayForm({ date: "2026-11-30", counterStock: "x" }))).toEqual({
      ok: false,
      errors: ["day", "counterStock"],
    });
  });

  it("answers notFound when the Product has no run at that time", async () => {
    expect(await scheduleActions.saveDayStock(null, dayForm({ ovenTime: "05:00" }))).toEqual({ ok: false, errors: ["notFound"] });
  });

  it("goes back to the standard", async () => {
    await scheduleActions.saveDayStock(null, dayForm());

    expect(await scheduleActions.resetDayStock(null, dayForm())).toEqual({ ok: true });

    expect(await today()).toMatchObject({ counterStock: 60, overridden: false });
  });

  it("answers final for a run past its Cutoff, and notFound when the day has no number of its own", async () => {
    await scheduleActions.saveDayStock(null, dayForm({ date: TODAY }));
    setNow(`${TODAY}T13:00:00+01:00`);

    expect(await scheduleActions.resetDayStock(null, dayForm({ date: TODAY }))).toEqual({ ok: false, errors: ["final"] });
    expect(await scheduleActions.resetDayStock(null, dayForm({ date: "2026-12-09" }))).toEqual({ ok: false, errors: ["notFound"] });
  });

  it("keeps the path of the day page in the sign-in redirect", async () => {
    cookie = undefined;
    const error = await refusal(() => scheduleActions.saveDayStock(null, dayForm()));
    expect(decodeURIComponent(error.digest)).toContain(dayStockPath(TOMORROW));
  });
});

describe("changeLimits", () => {
  it("saves the limits: totals in Kč, the rest as numbers", async () => {
    expect(await settingsActions.changeLimits(null, limitsForm())).toEqual({ ok: true });

    expect(await loadSettings(db)).toMatchObject({
      newCustomerTotalMinor: 60_000,
      newCustomerPiecesPerProduct: 12,
      regularTotalMinor: 120_000,
      noShowLimit: 3,
      noShowDays: 60,
      prepaidTotalMinor: 300_000,
      afterCutoffSharePercent: 25,
    });
  });

  it("answers the codes of the wrong fields, and saves nothing", async () => {
    const result = await settingsActions.changeLimits(null, limitsForm({ newCustomerTotal: "abc", noShowDays: "0" }));

    expect(result).toEqual({ ok: false, errors: ["newCustomerTotalMinor", "noShowDays"] });
    expect(await db.select().from(settings)).toEqual([]);
  });

  it("answers order when the limits do not rise", async () => {
    expect(await settingsActions.changeLimits(null, limitsForm({ newCustomerTotal: "2000" }))).toEqual({ ok: false, errors: ["order"] });
  });
});
