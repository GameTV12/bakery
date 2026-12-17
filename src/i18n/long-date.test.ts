import { afterEach, describe, expect, it, vi } from "vitest";
import { dayMonthLabel, longDateLabel } from "./long-date";

describe("longDateLabel", () => {
  it("writes a calendar date with its weekday, in Czech by default", () => {
    expect(longDateLabel("2026-12-01")).toBe("úterý 1. prosince 2026");
    expect(longDateLabel("2026-12-05")).toBe("sobota 5. prosince 2026");
  });

  it("does not move with the time zone: it is a date, not an instant", () => {
    expect(longDateLabel("2026-03-29")).toBe("neděle 29. března 2026");
  });
});

describe("dayMonthLabel", () => {
  it("writes the day and the month, as Czech does", () => {
    expect(dayMonthLabel("2026-12-08")).toBe("8. 12.");
    expect(dayMonthLabel("2026-11-24")).toBe("24. 11.");
  });
});

describe("the formatters of the dates", () => {
  afterEach(() => vi.restoreAllMocks());

  it("are built once for a locale, not on every call", () => {
    longDateLabel("2026-12-01");
    dayMonthLabel("2026-12-01");
    const built = vi.spyOn(Intl, "DateTimeFormat");

    for (let i = 0; i < 100; i++) {
      longDateLabel("2026-12-01");
      dayMonthLabel("2026-12-01");
    }

    expect(built).not.toHaveBeenCalled();
  });
});
