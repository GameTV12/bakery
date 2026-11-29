import { describe, expect, it } from "vitest";
import { pickupDayLabel, pickupTimeLabel } from "./pickup";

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

describe("pickupTimeLabel", () => {
  it.each([
    ["09:00", "9:00"],
    ["10:15", "10:15"],
    ["20:45", "20:45"],
  ])("%s is %s", (time, expected) => {
    expect(pickupTimeLabel(time)).toBe(expected);
  });
});
