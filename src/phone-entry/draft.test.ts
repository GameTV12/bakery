import { describe, expect, it } from "vitest";
import { parseDraft } from "./draft";

const line = (productId: unknown, quantity: unknown) => ({ productId, quantity });

describe("parseDraft", () => {
  it.each([
    ["no lines and no pickup", { lines: [], pickup: null }, { lines: [], pickup: null }],
    [
      "lines and a pickup",
      { lines: [line(7, 3), line(2147483647, 100)], pickup: { date: "2026-12-10", time: "09:00" } },
      { lines: [line(7, 3), line(2147483647, 100)], pickup: { date: "2026-12-10", time: "09:00" } },
    ],
    ["100 lines", { lines: Array.from({ length: 100 }, (_, i) => line(i + 1, 1)), pickup: null }, undefined],
  ])("accepts %s", (_label, raw, expected) => {
    expect(parseDraft(raw)).toEqual(expected ?? raw);
  });

  it.each([
    ["not an object", "evil"],
    ["null", null],
    ["undefined", undefined],
    ["a list", []],
    ["no lines", { pickup: null }],
    ["no pickup", { lines: [line(1, 1)] }],
    ["lines that are not a list", { lines: "x", pickup: null }],
    ["101 lines", { lines: Array.from({ length: 101 }, (_, i) => line(i + 1, 1)), pickup: null }],
    ["the same Product twice", { lines: [line(1, 1), line(1, 2)], pickup: null }],
    ["a Product id of 0", { lines: [line(0, 1)], pickup: null }],
    ["a negative Product id", { lines: [line(-1, 1)], pickup: null }],
    ["a Product id that is not a whole number", { lines: [line(1.5, 1)], pickup: null }],
    ["a Product id that Postgres cannot hold", { lines: [line(2147483648, 1)], pickup: null }],
    ["a Product id as text", { lines: [line("1", 1)], pickup: null }],
    ["a quantity of 0", { lines: [line(1, 0)], pickup: null }],
    ["a quantity of 101", { lines: [line(1, 101)], pickup: null }],
    ["a quantity that is not a whole number", { lines: [line(1, 2.5)], pickup: null }],
    ["a quantity as text", { lines: [line(1, "2")], pickup: null }],
    ["a pickup that is not an object", { lines: [], pickup: "2026-12-10 09:00" }],
    ["a pickup with a date that is not a date", { lines: [], pickup: { date: "zítra", time: "09:00" } }],
    ["a pickup with a time of one digit", { lines: [], pickup: { date: "2026-12-10", time: "9:00" } }],
    ["a pickup without a time", { lines: [], pickup: { date: "2026-12-10" } }],
  ])("gives null for %s", (_label, raw) => {
    expect(parseDraft(raw)).toBeNull();
  });

  it("drops what it does not know", () => {
    expect(parseDraft({ lines: [{ productId: 1, quantity: 1, price: 0 }], pickup: null, name: "Jana" })).toEqual({
      lines: [line(1, 1)],
      pickup: null,
    });
  });
});
