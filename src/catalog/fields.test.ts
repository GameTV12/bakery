import { describe, expect, it } from "vitest";
import { oneLine } from "./fields";

describe("oneLine", () => {
  it.each([
    ["", ""],
    ["   ", ""],
    ["koláč", "koláč"],
    ["  koláč  ", "koláč"],
    ["a\nb", "a b"],
    ["a\r\nb", "a b"],
    ["a\rb", "a b"],
    ["a\u2028b", "a b"],
    ["a\u2029b", "a b"],
    ["a  \n  b", "a b"],
    ["\na", "a"],
    ["a\n", "a"],
    ["\n\n", ""],
    ["a\n\n\nb", "a b"],
    [" \r\n a \r\n ", "a"],
    ["a  b", "a  b"],
    ["a \t \n \t b", "a b"],
    ["a\n \n b", "a b"],
  ])("turns %j into %j", (text, expected) => {
    expect(oneLine(text)).toBe(expected);
  });

  it("takes linear time on a long run of spaces", () => {
    const started = performance.now();
    expect(oneLine(`${" ".repeat(200_000)}x`)).toBe("x");
    expect(oneLine(`x${" ".repeat(200_000)}x`)).toBe(`x${" ".repeat(200_000)}x`);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
