import { afterEach, describe, expect, it, vi } from "vitest";
import { pickupDayLabel, pickupFormatter, pickupTimeLabel } from "./pickup";

const words = { today: "dnes", tomorrow: "zítra" };

describe("pickupDayLabel", () => {
  const today = "2026-12-01";

  it("says today and tomorrow in words", () => {
    expect(pickupDayLabel("2026-12-01", today, "cs", words)).toBe("dnes");
    expect(pickupDayLabel("2026-12-02", today, "cs", words)).toBe("zítra");
  });

  it("gives the short weekday and the day and month after that, in the locale's order", () => {
    expect(pickupDayLabel("2026-12-05", today, "cs", words)).toBe("so 5. 12.");
    expect(pickupDayLabel("2026-12-14", today, "cs", words)).toBe("po 14. 12.");
    expect(pickupDayLabel("2026-12-05", today, "en", words)).toBe("Sat, 12/5");
  });

  it("goes by calendar dates across a month end", () => {
    expect(pickupDayLabel("2027-01-01", "2026-12-31", "cs", words)).toBe("zítra");
    expect(pickupDayLabel("2027-01-02", "2026-12-31", "cs", words)).toBe("so 2. 1.");
  });
});

describe("pickupFormatter", () => {
  // A stand-in for the translate function of the Pickup messages.
  const t = (key: "today" | "tomorrow" | "at", values?: { day: string; time: string }) =>
    key === "at" ? `${values?.day} v ${values?.time}` : key === "today" ? "dnes" : "zítra";
  const format = pickupFormatter(t, "cs", "2026-12-01");

  it("writes a pickup as day and time", () => {
    expect(format.when({ date: "2026-12-01", time: "10:00" })).toBe("dnes v 10:00");
    expect(format.when({ date: "2026-12-02", time: "09:00" })).toBe("zítra v 9:00");
    expect(format.when({ date: "2026-12-05", time: "09:30" })).toBe("so 5. 12. v 9:30");
  });

  it("writes a day and a time alone", () => {
    expect(format.day("2026-12-01")).toBe("dnes");
    expect(format.time("09:30")).toBe("9:30");
  });
});

describe("pickupTimeLabel", () => {
  it.each([
    ["09:00", "9:00"],
    ["10:15", "10:15"],
    ["20:45", "20:45"],
  ])("%s is %s", (time, expected) => {
    expect(pickupTimeLabel(time)).toBe(expected);
  });
});

describe("the formatters of the day labels", () => {
  afterEach(() => vi.restoreAllMocks());

  it("are built once for a locale, not on every call", () => {
    pickupDayLabel("2026-12-05", "2026-12-01", "cs", words);
    const built = vi.spyOn(Intl, "DateTimeFormat");

    for (let i = 0; i < 100; i++) pickupDayLabel("2026-12-05", "2026-12-01", "cs", words);

    expect(built).not.toHaveBeenCalled();
  });
});
