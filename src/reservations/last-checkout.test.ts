import { describe, expect, it } from "vitest";
import { MAX_CARTS } from "@/lib/cart";
import { LAST_CHECKOUT_COOKIE, LAST_CHECKOUT_COOKIE_OPTIONS, lastCheckoutValue, othersOf } from "./last-checkout";

const A = "7f1c4b9e-5a3d-4c8e-9b2a-1d6e8f0a2b3c";
const B = "11111111-2222-4333-8444-555555555555";
const C = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("the last-checkout cookie", () => {
  it("is named for its feature and lives only under /rezervace", () => {
    expect(LAST_CHECKOUT_COOKIE).toBe("bakery8-last-checkout");
    expect(LAST_CHECKOUT_COOKIE_OPTIONS).toMatchObject({ path: "/rezervace", httpOnly: true });
  });

  it("lasts a day longer than the farthest pickup", () => {
    // 14 bookable days, plus one.
    expect(LAST_CHECKOUT_COOKIE_OPTIONS.maxAge).toBe(60 * 60 * 24 * 15);
  });
});

describe("lastCheckoutValue", () => {
  it("joins the tokens with commas", () => {
    expect(lastCheckoutValue([A, B])).toBe(`${A},${B}`);
  });
});

describe("othersOf", () => {
  it("gives the other tokens of a value that holds this one", () => {
    expect(othersOf(`${A},${B},${C}`, B)).toEqual([A, C]);
  });

  it("compares the token without regard to case, and lowercases the others", () => {
    expect(othersOf(`${A},${B.toUpperCase()}`, B)).toEqual([A]);
    expect(othersOf(`${A.toUpperCase()},${B}`, B)).toEqual([A]);
  });

  it("gives nothing when the value does not hold this token", () => {
    expect(othersOf(`${A},${B}`, C)).toEqual([]);
    expect(othersOf("", A)).toEqual([]);
    expect(othersOf(undefined, A)).toEqual([]);
  });

  it("drops what is not an access token, and repeats", () => {
    expect(othersOf(`${A},nonsense,${B},${B.toUpperCase()},,${A}`, A)).toEqual([B]);
  });

  it("reads at most MAX_CARTS tokens of a value", () => {
    const many = Array.from({ length: MAX_CARTS + 5 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const others = othersOf(many.join(","), many[0]);
    expect(others).toHaveLength(MAX_CARTS - 1);
    expect(others).not.toContain(many[0]);
  });
});
