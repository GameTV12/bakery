import { describe, expect, it } from "vitest";
import {
  counterPath,
  dayStockPath,
  deskPath,
  eveningPath,
  limitsPath,
  newProductPath,
  overviewPath,
  packingPath,
  parseDay,
  parseId,
  phoneEntryPath,
  pickupViewPath,
  planPath,
  planPrintPath,
  productPath,
  safeStaffPath,
  schedulePath,
  settingsPath,
  shoppingListPath,
  unmetRequestsPath,
  aiUsagePath,
  signInPath,
  suggestionsPath,
} from "./paths";

describe("signInPath", () => {
  it("remembers where to come back to, encoded", () => {
    expect(signInPath("/staff")).toBe("/staff/prihlaseni?next=%2Fstaff");
    expect(signInPath("/staff?den=2026-12-02")).toBe("/staff/prihlaseni?next=%2Fstaff%3Fden%3D2026-12-02");
  });

  it("puts the error flag first", () => {
    expect(signInPath("/staff", true)).toBe("/staff/prihlaseni?error=1&next=%2Fstaff");
  });
});

describe("deskPath", () => {
  it("is the desk, with a day when one is given", () => {
    expect(deskPath()).toBe("/staff");
    expect(deskPath("2026-12-01")).toBe("/staff?den=2026-12-01");
  });
});

describe("the Bake Plan paths", () => {
  it("are the plan, its print view and the overview, with a day or a filter when given", () => {
    expect(planPath()).toBe("/staff/peceni");
    expect(planPath("2026-12-01")).toBe("/staff/peceni?den=2026-12-01");
    expect(planPrintPath()).toBe("/staff/peceni/tisk");
    expect(planPrintPath("2026-12-01")).toBe("/staff/peceni/tisk?den=2026-12-01");
    expect(overviewPath()).toBe("/staff/prehled");
    expect(overviewPath(true)).toBe("/staff/prehled?nove=1");
  });
});

describe("the settings paths", () => {
  it("are the list of Products, the Product editor, the schedule, the day and the limits", () => {
    expect(settingsPath()).toBe("/staff/nastaveni");
    expect(newProductPath()).toBe("/staff/nastaveni/vyrobky/novy");
    expect(productPath(7)).toBe("/staff/nastaveni/vyrobky/7");
    expect(schedulePath()).toBe("/staff/nastaveni/rozvrh");
    expect(schedulePath(7)).toBe("/staff/nastaveni/rozvrh/7");
    expect(dayStockPath()).toBe("/staff/nastaveni/den");
    expect(dayStockPath("2026-12-02")).toBe("/staff/nastaveni/den?den=2026-12-02");
    expect(limitsPath()).toBe("/staff/nastaveni/limity");
  });

  it("stay inside the Staff area, so sign-in may send the owner back to them", () => {
    for (const path of [settingsPath(), newProductPath(), productPath(7), schedulePath(7), dayStockPath("2026-12-02"), limitsPath()]) {
      expect(safeStaffPath(path)).toBe(path);
    }
  });
});

describe("shoppingListPath", () => {
  it("is the Shopping List, for a number of days or, without one, for the default", () => {
    expect(shoppingListPath()).toBe("/staff/prehled/nakup");
    expect(shoppingListPath(3)).toBe("/staff/prehled/nakup?dni=3");
    expect(safeStaffPath(shoppingListPath(3))).toBe("/staff/prehled/nakup?dni=3");
  });
});

describe("the owner's insight pages", () => {
  it("are under the overview, and sign-in may send the user back to them", () => {
    expect(unmetRequestsPath()).toBe("/staff/prehled/poptavka");
    expect(aiUsagePath()).toBe("/staff/prehled/ai");
    expect(safeStaffPath(unmetRequestsPath())).toBe("/staff/prehled/poptavka");
    expect(safeStaffPath(aiUsagePath())).toBe("/staff/prehled/ai");
  });
});

describe("the end-of-day paths", () => {
  it("are the evening form and the suggestions, for one day or, without a day, for the default one", () => {
    expect(eveningPath()).toBe("/staff/vecer");
    expect(eveningPath("2026-12-01")).toBe("/staff/vecer?den=2026-12-01");
    expect(suggestionsPath()).toBe("/staff/nastaveni/navrhy");
    expect(suggestionsPath("2026-12-02")).toBe("/staff/nastaveni/navrhy?den=2026-12-02");
  });

  it("stay inside the Staff area, so sign-in may send the user back to them", () => {
    for (const path of [eveningPath("2026-12-01"), suggestionsPath("2026-12-02")]) expect(safeStaffPath(path)).toBe(path);
  });
});

describe("counterPath", () => {
  it("is the counter, with the search when there is one", () => {
    expect(counterPath()).toBe("/staff/vydej");
    expect(counterPath("")).toBe("/staff/vydej");
    expect(counterPath("R-4821")).toBe("/staff/vydej?q=R-4821");
  });

  it("encodes the query", () => {
    expect(counterPath("Jan Novák & syn")).toBe("/staff/vydej?q=Jan+Nov%C3%A1k+%26+syn");
  });
});

describe("phoneEntryPath", () => {
  it("is the phone entry screen, with the Reservation that was just created when there is one", () => {
    expect(phoneEntryPath()).toBe("/staff/telefon");
    expect(phoneEntryPath(42)).toBe("/staff/telefon?hotovo=42");
    expect(safeStaffPath(phoneEntryPath(42))).toBe("/staff/telefon?hotovo=42");
  });
});

describe("pickupViewPath", () => {
  it("is the pickup view of one Reservation", () => {
    expect(pickupViewPath(42)).toBe("/staff/vydej/42");
  });
});

describe("packingPath", () => {
  it("is the packing list, for one day or, without a day, for today", () => {
    expect(packingPath()).toBe("/staff/baleni");
    expect(packingPath("2026-12-01")).toBe("/staff/baleni?den=2026-12-01");
  });
});

describe("safeStaffPath: where sign-in may send the user afterwards", () => {
  it.each(["/staff", "/staff/", "/staff?den=2026-12-02", "/staff/prihlaseni", "/staff/pekarna?x=1&y=2", "/staff/vydej?q=R-4821", "/staff/vydej/42", "/staff/baleni?den=2026-12-02"])("keeps %s", (path) => {
    expect(safeStaffPath(path)).toBe(path);
  });

  it.each([
    "https://evil.example/staff",
    "//evil.example/staff",
    "//staff",
    "/\\evil.example",
    "/staff\\evil",
    "/stafford",
    "/staffx/staff",
    "/",
    "/rezervace/abc",
    "staff",
    "javascript:alert(1)",
    "/staff\n/x",
    "",
  ])("falls back to /staff for %j", (path) => {
    expect(safeStaffPath(path)).toBe("/staff");
  });

  it("falls back to /staff when there is no usable text", () => {
    expect(safeStaffPath(undefined)).toBe("/staff");
    expect(safeStaffPath(["/staff"])).toBe("/staff");
    expect(safeStaffPath(null)).toBe("/staff");
  });
});

describe("parseDay: the day of the desk", () => {
  const TODAY = "2026-12-01";

  it("takes a real calendar date", () => {
    expect(parseDay("2026-12-24", TODAY)).toBe("2026-12-24");
    expect(parseDay("2028-02-29", TODAY)).toBe("2028-02-29");
  });

  it("falls back to today for year 0000, which the database does not have", () => {
    expect(parseDay("0000-06-15", TODAY)).toBe(TODAY);
  });

  it.each([undefined, "", "tomorrow", "2026-13-01", "2026-02-30", "2026-2-3", "2026-12-01x", ["2026-12-02"], "99999-01-01"])(
    "falls back to today for %j",
    (raw) => {
      expect(parseDay(raw, TODAY)).toBe(TODAY);
    },
  );
});

describe("parseId", () => {
  it("takes a plain number of up to 9 digits", () => {
    expect(parseId("42")).toBe(42);
    expect(parseId("0007")).toBe(7);
    expect(parseId("999999999")).toBe(999_999_999);
  });

  it.each(["", "abc", "-1", "1.5", "1e3", " 12", "12 ", "1234567890", "12abc", "0x10"])("is null for %j", (raw) => {
    expect(parseId(raw)).toBeNull();
  });
});
