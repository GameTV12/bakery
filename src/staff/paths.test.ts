import { describe, expect, it } from "vitest";
import { deskPath, parseDay, safeStaffPath, signInPath } from "./paths";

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

describe("safeStaffPath: where sign-in may send the user afterwards", () => {
  it.each(["/staff", "/staff/", "/staff?den=2026-12-02", "/staff/prihlaseni", "/staff/pekarna?x=1&y=2"])("keeps %s", (path) => {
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

  it.each([undefined, "", "tomorrow", "2026-13-01", "2026-02-30", "2026-2-3", "2026-12-01x", ["2026-12-02"], "99999-01-01"])(
    "falls back to today for %j",
    (raw) => {
      expect(parseDay(raw, TODAY)).toBe(TODAY);
    },
  );
});
