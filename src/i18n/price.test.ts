import { afterEach, describe, expect, it, vi } from "vitest";
import { formatPrice } from "./price";

afterEach(() => vi.restoreAllMocks());

describe("formatPrice", () => {
  it.each([
    [450, "cs", "4,50\u00a0Kč"],
    [7900, "cs", "79\u00a0Kč"],
    [7900, "en", "CZK\u00a079"],
    [450, "en", "CZK\u00a04.50"],
  ] as const)("formats %i haléřů in %s as %j", (minor, locale, expected) => {
    expect(formatPrice(minor, locale)).toBe(expected);
  });

  it("builds a formatter once for a locale and a number of decimals, not on every call", () => {
    formatPrice(450, "cs");
    formatPrice(7900, "cs");
    const built = vi.spyOn(Intl, "NumberFormat");

    for (let i = 0; i < 100; i++) {
      formatPrice(450 + i * 100, "cs");
      formatPrice(7900 + i * 100, "cs");
    }

    expect(built).not.toHaveBeenCalled();
  });
});
