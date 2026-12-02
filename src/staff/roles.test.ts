import { describe, expect, it } from "vitest";
import { homePath, isStaffRole, mayOpen, OWNER, STAFF_ROLES } from "./roles";

describe("the Staff roles", () => {
  it("are the owner and the baker; a Customer has none", () => {
    expect([...STAFF_ROLES]).toEqual(["owner", "baker"]);
    expect(isStaffRole("owner")).toBe(true);
    expect(isStaffRole("baker")).toBe(true);
    expect(isStaffRole("customer")).toBe(false);
    expect(isStaffRole("")).toBe(false);
    expect(isStaffRole(null)).toBe(false);
    expect(isStaffRole(undefined)).toBe(false);
  });

  it("allow only the owner by default", () => {
    expect([...OWNER]).toEqual(["owner"]);
  });
});

describe("mayOpen", () => {
  it.each(["/staff", "/staff/vydej/1", "/staff/nastaveni/limity", "/staff/peceni", "/staff/prehled/ai", "/api/staff/assistant"])(
    "lets the owner open %s",
    (pathname) => {
      expect(mayOpen("owner", pathname)).toBe(true);
    },
  );

  it.each(["/staff/peceni", "/staff/peceni/", "/staff/peceni/tisk", "/staff/peceni/tisk/"])("lets the baker open %s", (pathname) => {
    expect(mayOpen("baker", pathname)).toBe(true);
  });

  it.each([
    "/staff",
    "/staff/",
    "/staff/vydej",
    "/staff/prehled",
    "/staff/nastaveni/limity",
    "/staff/peceni/jine",
    "/staff/peceniX",
    "/staff/peceni/tisk/x",
    "/api/staff/assistant",
    "/api/staff/reservations/1/pickup",
  ])("refuses the baker %s", (pathname) => {
    expect(mayOpen("baker", pathname)).toBe(false);
  });
});

describe("homePath", () => {
  it("is the Bake Plan for the baker and the desk for the owner", () => {
    expect(homePath("baker")).toBe("/staff/peceni");
    expect(homePath("owner")).toBe("/staff");
  });
});
