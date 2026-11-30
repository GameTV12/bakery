import { describe, expect, it } from "vitest";
import { weekdayShort, weekdaysLabel } from "./weekday";

const WORDS = { daily: "denně" };

describe("weekdayShort", () => {
  it("gives the Czech short name of an ISO weekday", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(weekdayShort)).toEqual(["po", "út", "st", "čt", "pá", "so", "ne"]);
  });
});

describe("weekdaysLabel", () => {
  it.each([
    [[1, 2, 3, 4, 5, 6, 7], "denně"],
    [[7, 6, 5, 4, 3, 2, 1], "denně"],
    [[1, 2, 3, 4, 5, 6], "po–so"],
    [[5, 6, 7], "pá–ne"],
    [[1, 2, 3], "po–st"],
    [[2, 4, 6], "út, čt, so"],
    [[6, 7], "so, ne"],
    [[1, 2], "po, út"],
    [[3], "st"],
    [[1, 2, 3, 5], "po–st, pá"],
    [[1, 3, 4, 5, 7], "po, st–pá, ne"],
    [[6, 5, 7, 5], "pá–ne"],
  ])("writes %j as %j", (weekdays, label) => {
    expect(weekdaysLabel(weekdays, WORDS)).toBe(label);
  });
});
