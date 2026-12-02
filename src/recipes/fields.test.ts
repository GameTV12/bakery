import { describe, expect, it } from "vitest";
import { isShoppingDays, parseAmount, parseShoppingDays } from "./fields";

describe("isShoppingDays", () => {
  it("is a whole number from 1 to 13: tomorrow to the last bookable day", () => {
    for (const days of [1, 7, 13]) expect(isShoppingDays(days), String(days)).toBe(true);
    for (const days of [0, 14, -1, 1.5, Number.NaN, "7", null]) expect(isShoppingDays(days), String(days)).toBe(false);
  });
});

describe("parseShoppingDays", () => {
  it("reads the number of days, and shows 7 for anything that is not one", () => {
    expect(parseShoppingDays("3")).toBe(3);
    expect(parseShoppingDays("13")).toBe(13);
    for (const raw of [undefined, "", "0", "14", "-2", "1.5", "abc", "3x", ["3", "4"], "0003000"]) expect(parseShoppingDays(raw), String(raw)).toBe(7);
  });
});

describe("parseAmount", () => {
  it("reads a decimal comma or a point", () => {
    expect(parseAmount("2,5")).toBe(2.5);
    expect(parseAmount(" 2.5 ")).toBe(2.5);
    expect(parseAmount("50")).toBe(50);
    expect(parseAmount("0,125")).toBe(0.125);
  });

  it("is NaN for text that is no plain positive number", () => {
    for (const text of ["", "abc", "-1", "1e3", "1,2,3", "2 g", ",5", "1,", "Infinity"]) expect(parseAmount(text), text).toBeNaN();
  });
});
