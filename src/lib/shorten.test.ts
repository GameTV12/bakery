import { describe, expect, it } from "vitest";
import { shorten } from "./shorten";

describe("shorten", () => {
  it("leaves a text of at most `max` characters as it is", () => {
    expect(shorten("abc", 3)).toBe("abc");
    expect(shorten("abc", 10)).toBe("abc");
    expect(shorten("", 0)).toBe("");
  });

  it("cuts a longer text to exactly `max` characters, the last of them an ellipsis", () => {
    const cut = shorten("abcdefghij", 6);
    expect(cut).toBe("abcde…");
    expect(cut).toHaveLength(6);
  });

  it("never splits a surrogate pair", () => {
    // "😀" is two UTF-16 units; a cut to 4 would keep "ab" + the first half of it.
    const cut = shorten("ab😀cd", 4);
    expect(cut).toBe("ab…");
    expect(cut).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
    expect(shorten("😀😀😀", 4)).toBe("😀…");
  });

  it("gives an empty text for a `max` under 1", () => {
    expect(shorten("abc", 0)).toBe("");
    expect(shorten("abc", -5)).toBe("");
  });
});
