import { describe, expect, it } from "vitest";
import { instantLabel } from "./instant";

describe("instantLabel", () => {
  const at = new Date("2026-11-30T14:05:00+01:00");

  it("shows the Prague time alone on the reference day", () => {
    expect(instantLabel(at, "2026-11-30")).toBe("14:05");
    expect(instantLabel(new Date("2026-11-30T09:00:00+01:00"), "2026-11-30")).toBe("9:00");
  });

  it("adds the day and month on another day, or when there is no reference day", () => {
    expect(instantLabel(at, "2026-12-01")).toBe("30. 11. 14:05");
    expect(instantLabel(at, null)).toBe("30. 11. 14:05");
  });

  it("goes by the Prague date, not the UTC one", () => {
    // 00:30 in Prague on 1 December is still 30 November in UTC.
    expect(instantLabel(new Date("2026-12-01T00:30:00+01:00"), "2026-12-01")).toBe("0:30");
    expect(instantLabel(new Date("2026-12-01T00:30:00+01:00"), null)).toBe("1. 12. 0:30");
  });
});
