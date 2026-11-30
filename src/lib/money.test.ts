import { describe, expect, it } from "vitest";
import { formatKc, parseKc } from "./money";

describe("parseKc", () => {
  it.each([
    ["4,50", 450],
    ["4.5", 450],
    ["4,5", 450],
    ["79", 7900],
    ["0", 0],
    ["0,05", 5],
    ["1 000", 100_000],
    ["1\u00a0000", 100_000], // non-breaking space
    ["1\u202f000,50", 100_050], // narrow non-breaking space
    ["  149  ", 14_900],
    ["100000", 10_000_000],
  ])("reads %j as %s haléřů", (text, minor) => {
    expect(parseKc(text)).toBe(minor);
  });

  it.each(["", "   ", "abc", "-1", "+5", "1,234", "1.234", "1e3", "4,", ",5", "4,5,0", "4 Kč", "1234567890", "0x10", "4;50"])(
    "is null for %j",
    (text) => {
      expect(parseKc(text)).toBeNull();
    },
  );

  it.each(["4 50", "1 00", "10 00", "1 0000", "1  000", "1000 000"])("is null for %j: a space only groups thousands", (text) => {
    expect(parseKc(text)).toBeNull();
  });
});

describe("formatKc", () => {
  it.each([
    [450, "4,50"],
    [7900, "79"],
    [100_000, "1000"],
    [5, "0,05"],
    [4510, "45,10"],
    [0, "0"],
  ])("writes %s haléřů as %j", (minor, text) => {
    expect(formatKc(minor)).toBe(text);
  });

  it("gives text that parseKc reads back", () => {
    for (const minor of [1, 99, 450, 7900, 100_000, 10_000_000]) expect(parseKc(formatKc(minor))).toBe(minor);
  });
});
