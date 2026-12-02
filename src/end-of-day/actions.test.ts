import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { bakeRunOverrides, reservations, runResults, settings, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { productSchedule } from "@/schedule/service";
import { type Catalog, insertCatalog } from "../../tests/support/reservation-rows";
import { bakerCookie, customerCookie, staffCookie } from "../../tests/support/staff";
import * as actions from "./actions";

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
const TOMORROW = "2026-12-02"; // Wednesday, ISO weekday 3

let catalog: Catalog;
let owner: string;
let customer: string;
let baker: string;

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
}

beforeAll(async () => {
  owner = await staffCookie();
  customer = await customerCookie();
  baker = await bakerCookie();
  catalog = await insertCatalog(db);
});

beforeEach(async () => {
  setNow(`${TODAY}T22:00:00+01:00`);
  await db.delete(reservations);
  await db.delete(runResults);
  await db.delete(bakeRunOverrides);
  await db.delete(standardSchedule);
  await db.delete(settings);
  await db.insert(standardSchedule).values({ productId: catalog.rohlik, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 60 });
  cookie = owner;
});

afterEach(resetClock);

const resultForm = (over: Record<string, string> = {}) =>
  form({ product: String(catalog.rohlik), date: TODAY, ovenTime: "06:00", leftover: "12", soldOutAt: "", ...over });

const acceptForm = (over: Record<string, string> = {}) =>
  form({ product: String(catalog.rohlik), date: TOMORROW, ovenTime: "06:00", counterStock: "85", scope: "weekday", ...over });

/** THE list of every end-of-day action, each with a form that the service would accept. */
const ACTIONS: { name: string; call: () => Promise<unknown> }[] = [
  { name: "saveRunResult", call: () => actions.saveRunResult(null, resultForm()) },
  { name: "acceptSuggestion", call: () => actions.acceptSuggestion(null, acceptForm()) },
];

async function rows() {
  return { results: await db.select().from(runResults), schedule: await db.select().from(standardSchedule), overrides: await db.select().from(bakeRunOverrides) };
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

describe("every end-of-day action is for Staff", () => {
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
      const before = await rows();

      const error = await refusal(call);

      expect(error.message).toBe("NEXT_REDIRECT");
      expect(error.digest).toContain("/staff/prihlaseni");
      expect(await rows()).toEqual(before);
    });
  });

  it.each(ACTIONS)("$name redirects a baker to the Bake Plan and changes nothing", async ({ call }) => {
    cookie = baker;
    const before = await rows();

    const error = await refusal(call);

    expect(error.message).toBe("NEXT_REDIRECT");
    expect(error.digest).toContain(";/staff/peceni;");
    expect(await rows()).toEqual(before);
  });

  it("lets Staff through every one of them", async () => {
    for (const { name, call } of ACTIONS) expect(await call(), name).toEqual({ ok: true });
  });
});

describe("saveRunResult", () => {
  it("stores the pieces left", async () => {
    expect(await actions.saveRunResult(null, resultForm({ leftover: " 12 " }))).toEqual({ ok: true });
    expect((await rows()).results).toMatchObject([{ productId: catalog.rohlik, bakeDate: TODAY, ovenTime: "06:00", leftover: 12, soldOutAt: null }]);
  });

  it("stores the time it sold out, and reads 9:30 as 09:30", async () => {
    expect(await actions.saveRunResult(null, resultForm({ leftover: "", soldOutAt: "9:30" }))).toEqual({ ok: true });
    expect((await rows()).results).toMatchObject([{ leftover: null, soldOutAt: "09:30" }]);
  });

  it("does not read a number that is not one as an empty box", async () => {
    expect(await actions.saveRunResult(null, resultForm({ leftover: "abc" }))).toEqual({ ok: false, errors: ["leftover"] });
    expect(await actions.saveRunResult(null, resultForm({ leftover: "1,5" }))).toEqual({ ok: false, errors: ["leftover"] });
    expect(await actions.saveRunResult(null, resultForm({ leftover: "-3" }))).toEqual({ ok: false, errors: ["leftover"] });
    expect(await actions.saveRunResult(null, resultForm({ leftover: "abc", soldOutAt: "" }))).toEqual({ ok: false, errors: ["leftover"] });
    expect((await rows()).results).toEqual([]);
  });

  it("answers the codes of the wrong fields", async () => {
    expect(await actions.saveRunResult(null, resultForm({ leftover: "", soldOutAt: "" }))).toEqual({ ok: false, errors: ["empty"] });
    expect(await actions.saveRunResult(null, resultForm({ soldOutAt: "11:00" }))).toEqual({ ok: false, errors: ["both"] });
    expect(await actions.saveRunResult(null, resultForm({ leftover: "", soldOutAt: "soon" }))).toEqual({ ok: false, errors: ["soldOutAt"] });
    expect(await actions.saveRunResult(null, resultForm({ date: TOMORROW }))).toEqual({ ok: false, errors: ["day"] });
    expect(await actions.saveRunResult(null, resultForm({ date: "x" }))).toEqual({ ok: false, errors: ["day"] });
  });

  it("answers notFound for a run or a Product that is not there", async () => {
    expect(await actions.saveRunResult(null, resultForm({ product: "9999" }))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await actions.saveRunResult(null, resultForm({ product: "" }))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await actions.saveRunResult(null, resultForm({ ovenTime: "07:00" }))).toEqual({ ok: false, errors: ["notFound"] });
  });
});

describe("acceptSuggestion", () => {
  const runs = async () => (await productSchedule(db, catalog.rohlik))!.runs.map((r) => [r.weekdays, r.counterStock]);

  beforeEach(() => setNow(`${TODAY}T10:00:00+01:00`)); // the Cutoff of tomorrow's run is at 17:00 today

  it("for the weekday: changes the Standard Schedule for every such weekday", async () => {
    expect(await actions.acceptSuggestion(null, acceptForm())).toEqual({ ok: true });
    expect(await runs()).toEqual([
      [[1, 2, 4, 5, 6, 7], 60],
      [[3], 85],
    ]);
    // Only last Wednesday (7 days back is still final) is pinned to its 60: its Cutoff has passed. Nothing is pinned for the days ahead.
    expect((await rows()).overrides).toMatchObject([{ bakeDate: "2026-11-25", counterStock: 60 }]);
  });

  it("for the weekday: a day that is already past its Cutoff keeps its number", async () => {
    setNow(`${TODAY}T22:00:00+01:00`);

    expect(await actions.acceptSuggestion(null, acceptForm())).toEqual({ ok: true });

    expect((await rows()).overrides).toMatchObject([
      { bakeDate: "2026-11-25", counterStock: 60 },
      { bakeDate: TOMORROW, counterStock: 60 },
    ]);
    expect(await runs()).toEqual([
      [[1, 2, 4, 5, 6, 7], 60],
      [[3], 85],
    ]);
  });

  it("for the day: sets that day's own number and leaves the Standard Schedule", async () => {
    expect(await actions.acceptSuggestion(null, acceptForm({ scope: "day" }))).toEqual({ ok: true });
    expect(await runs()).toEqual([[[1, 2, 3, 4, 5, 6, 7], 60]]);
    expect((await rows()).overrides).toMatchObject([{ productId: catalog.rohlik, bakeDate: TOMORROW, ovenTime: "06:00", counterStock: 85 }]);
  });

  it.each(["", "everything", "WEEKDAY", "week"])("refuses the scope %j and changes nothing", async (scope) => {
    const before = await rows();
    expect(await actions.acceptSuggestion(null, acceptForm({ scope }))).toEqual({ ok: false, errors: ["scope"] });
    expect(await rows()).toEqual(before);
  });

  it("refuses a day that is not from tomorrow to a week from today", async () => {
    const before = await rows();
    for (const date of [TODAY, "2026-11-30", "2026-12-09", "2026-02-30", "2026-13-01", "", "tomorrow"]) {
      for (const scope of ["weekday", "day"]) {
        expect(await actions.acceptSuggestion(null, acceptForm({ date, scope })), `${date} ${scope}`).toEqual({ ok: false, errors: ["day"] });
      }
    }
    expect(await rows()).toEqual(before);
    expect(await actions.acceptSuggestion(null, acceptForm({ date: "2026-12-08" }))).toEqual({ ok: true });
  });

  it("answers the code of a number that is not a Counter Stock", async () => {
    for (const counterStock of ["abc", "", "-5", "1,5", "10000"]) {
      expect(await actions.acceptSuggestion(null, acceptForm({ counterStock })), counterStock).toEqual({ ok: false, errors: ["counterStock"] });
    }
    expect((await rows()).overrides).toEqual([]);
  });

  it("answers notFound for a run that is not there", async () => {
    expect(await actions.acceptSuggestion(null, acceptForm({ product: "9999" }))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await actions.acceptSuggestion(null, acceptForm({ product: "" }))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await actions.acceptSuggestion(null, acceptForm({ ovenTime: "07:00" }))).toEqual({ ok: false, errors: ["notFound"] });
    expect(await actions.acceptSuggestion(null, acceptForm({ ovenTime: "07:00", scope: "day" }))).toEqual({ ok: false, errors: ["notFound"] });
  });
});
