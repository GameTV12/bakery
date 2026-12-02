import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { recipeIngredients } from "@/db/schema";
import { type Catalog, insertCatalog } from "../../tests/support/reservation-rows";
import { bakerCookie, customerCookie, staffCookie } from "../../tests/support/staff";
import * as actions from "./actions";
import { getRecipe, setRecipe } from "./service";

// A Server Action reads the session from the request's headers. Outside a request there are none,
// so the test says which cookie the request carries.
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  headers: async () => new Headers(cookie ? { cookie } : {}),
}));
// `refresh()` only works inside a request.
vi.mock("next/cache", () => ({ refresh: () => {} }));

const db = getDb();

let catalog: Catalog;
let owner: string;
let customer: string;
let baker: string;

/** A form as the editor sends it: the Product, and one `name`, `amount` and `unit` per row. */
function form(product: string, rows: [name: string, amount: string, unit: string][]): FormData {
  const data = new FormData();
  data.append("product", product);
  for (const [name, amount, unit] of rows) {
    data.append("name", name);
    data.append("amount", amount);
    data.append("unit", unit);
  }
  return data;
}

beforeAll(async () => {
  owner = await staffCookie();
  customer = await customerCookie();
  baker = await bakerCookie();
  catalog = await insertCatalog(db);
});

beforeEach(async () => {
  await db.delete(recipeIngredients);
  cookie = owner;
});

afterEach(() => {
  cookie = owner;
});

const validForm = () => form(String(catalog.rohlik), [["Mouka hladká", "50", "g"]]);

/** THE list of every recipe action, each with a form that the service would accept. */
const ACTIONS: { name: string; call: () => Promise<unknown> }[] = [{ name: "saveRecipe", call: () => actions.saveRecipe(null, validForm()) }];

/** The error of a call that must be refused: a redirect to sign-in. */
async function refusal(call: () => Promise<unknown>): Promise<{ message: string; digest: string }> {
  try {
    await call();
  } catch (error) {
    return error as { message: string; digest: string };
  }
  throw new Error("Expected the action to be refused");
}

describe("every recipe action is for Staff", () => {
  it("is listed here: the list has every exported action", () => {
    const exported = Object.entries(actions)
      .filter(([, value]) => typeof value === "function")
      .map(([name]) => name);
    expect(ACTIONS.map((a) => a.name).sort()).toEqual(exported.sort());
  });

  describe.each([
    ["no session", () => undefined],
    ["a Customer session (no role)", () => customer],
  ])("with %s", (_name, makeCookie) => {
    it.each(ACTIONS)("$name redirects to sign-in and changes nothing", async ({ call }) => {
      cookie = makeCookie();

      const error = await refusal(call);

      expect(error.message).toBe("NEXT_REDIRECT");
      expect(error.digest).toContain("/staff/prihlaseni");
      expect(await db.select().from(recipeIngredients)).toEqual([]);
    });
  });

  it.each(ACTIONS)("$name redirects a baker to the Bake Plan and changes nothing", async ({ call }) => {
    cookie = baker;

    const error = await refusal(call);

    expect(error.message).toBe("NEXT_REDIRECT");
    expect(error.digest).toContain(";/staff/peceni;");
    expect(await db.select().from(recipeIngredients)).toEqual([]);
  });

  it("lets Staff through every one of them", async () => {
    for (const { name, call } of ACTIONS) expect(await call(), name).toEqual({ ok: true });
  });
});

describe("saveRecipe", () => {
  it("stores the rows, reads a decimal comma and trims the name", async () => {
    const answer = await actions.saveRecipe(null, form(String(catalog.rohlik), [[" Mouka hladká ", "50", "g"], ["Vejce", "0,5", "ks"], ["Mléko", " 12,25 ", "ml"]]));

    expect(answer).toEqual({ ok: true });
    expect(await getRecipe(db, catalog.rohlik)).toEqual([
      { name: "Mouka hladká", amount: 50, unit: "g" },
      { name: "Vejce", amount: 0.5, unit: "ks" },
      { name: "Mléko", amount: 12.25, unit: "ml" },
    ]);
  });

  it("skips the rows with both the name and the amount empty, and a save replaces the recipe", async () => {
    await setRecipe(db, catalog.rohlik, [{ name: "Sůl", amount: 1, unit: "g" }, { name: "Cukr", amount: 2, unit: "g" }]);

    expect(await actions.saveRecipe(null, form(String(catalog.rohlik), [["Sůl", "1", "g"], ["", "", "g"], ["  ", " ", "ml"], ["", "", "ks"]]))).toEqual({ ok: true });

    expect(await getRecipe(db, catalog.rohlik)).toEqual([{ name: "Sůl", amount: 1, unit: "g" }]);
  });

  it("clears the recipe when every row is empty", async () => {
    await setRecipe(db, catalog.rohlik, [{ name: "Sůl", amount: 1, unit: "g" }]);

    expect(await actions.saveRecipe(null, form(String(catalog.rohlik), [["", "", "g"]]))).toEqual({ ok: true });

    expect(await getRecipe(db, catalog.rohlik)).toEqual([]);
  });

  it("does not touch another Product's recipe", async () => {
    await setRecipe(db, catalog.kolac, [{ name: "Mák", amount: 20, unit: "g" }]);
    await actions.saveRecipe(null, validForm());
    expect(await getRecipe(db, catalog.kolac)).toEqual([{ name: "Mák", amount: 20, unit: "g" }]);
  });

  it("answers the codes of the wrong fields, a half-filled row included, and keeps the stored recipe", async () => {
    await setRecipe(db, catalog.rohlik, [{ name: "Sůl", amount: 1, unit: "g" }]);
    const id = String(catalog.rohlik);
    const answer = (rows: [string, string, string][]) => actions.saveRecipe(null, form(id, rows));

    expect(await answer([["", "5", "g"]])).toEqual({ ok: false, errors: ["name"] });
    expect(await answer([["Mouka", "", "g"]])).toEqual({ ok: false, errors: ["amount"] });
    expect(await answer([["Mouka", "abc", "g"]])).toEqual({ ok: false, errors: ["amount"] });
    expect(await answer([["Mouka", "-5", "g"]])).toEqual({ ok: false, errors: ["amount"] });
    expect(await answer([["Mouka", "0", "g"]])).toEqual({ ok: false, errors: ["amount"] });
    expect(await answer([["Mouka", "1,2345", "g"]])).toEqual({ ok: false, errors: ["amount"] });
    expect(await answer([["Mouka", "5", "kg"]])).toEqual({ ok: false, errors: ["unit"] });
    expect(await answer([["Mouka", "5", "g"], ["mouka", "6", "g"]])).toEqual({ ok: false, errors: ["duplicate"] });

    expect(await getRecipe(db, catalog.rohlik)).toEqual([{ name: "Sůl", amount: 1, unit: "g" }]);
  });

  it("answers notFound for a Product that is not there or an id that is no number", async () => {
    expect(await actions.saveRecipe(null, form("9999", [["Mouka", "5", "g"]]))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await actions.saveRecipe(null, form("", [["Mouka", "5", "g"]]))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await actions.saveRecipe(null, form("abc", [["Mouka", "5", "g"]]))).toEqual({ ok: false, errors: ["notFound"] });
  });

  it("refuses rows whose fields do not line up", async () => {
    const data = form(String(catalog.rohlik), [["Mouka", "5", "g"]]);
    data.append("name", "Sůl"); // a name with no amount and no unit
    expect(await actions.saveRecipe(null, data)).toEqual({ ok: false, errors: ["amount", "unit"] });
  });
});
