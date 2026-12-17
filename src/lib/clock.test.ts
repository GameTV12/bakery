import { afterEach, describe, expect, it } from "vitest";
import { addDays, clockTimeOf, isCalendarDate, isoWeekday, now, pragueDate, pragueInstant, pragueTime, resetClock, setNow } from "./clock";

afterEach(() => {
  resetClock();
});

describe("clock", () => {
  it("returns a time that tests can set and reset", () => {
    setNow("2020-12-01T09:30:00Z");
    expect(now().toISOString()).toBe("2020-12-01T09:30:00.000Z");
    resetClock();
    // Back on the system time: well after the instant set above.
    expect(now().getTime()).toBeGreaterThan(Date.parse("2020-12-01T09:30:00Z"));
  });

  it("accepts a Date as well as an ISO string", () => {
    setNow(new Date("2026-06-15T12:00:00Z"));
    expect(now().toISOString()).toBe("2026-06-15T12:00:00.000Z");
  });

  it("hands out copies, so callers cannot move the clock", () => {
    setNow("2026-12-01T09:30:00Z");
    now().setUTCFullYear(1999);
    expect(now().toISOString()).toBe("2026-12-01T09:30:00.000Z");
  });

  describe("fixed instant from the environment", () => {
    it("is honoured in fakes mode", () => {
      const env = { BAKERY_FAKES: "1", BAKERY_FIXED_NOW: "2026-12-01T10:00:00+01:00" };
      expect(now(env).toISOString()).toBe("2026-12-01T09:00:00.000Z");
    });

    it("is ignored when fakes mode is off", () => {
      const env = { BAKERY_FIXED_NOW: "2026-12-01T10:00:00+01:00" };
      expect(now(env).toISOString()).not.toBe("2026-12-01T09:00:00.000Z");
    });

    it("is ignored in Vercel production, even in fakes mode", () => {
      const env = {
        BAKERY_FAKES: "1",
        BAKERY_FIXED_NOW: "2026-12-01T10:00:00+01:00",
        VERCEL_ENV: "production",
      };
      expect(now(env).toISOString()).not.toBe("2026-12-01T09:00:00.000Z");
    });

    it("is overridden by setNow", () => {
      const env = { BAKERY_FAKES: "1", BAKERY_FIXED_NOW: "2026-12-01T10:00:00+01:00" };
      setNow("2027-01-01T00:00:00Z");
      expect(now(env).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    });

    it("fails loudly on a value that is not a date", () => {
      expect(() => now({ BAKERY_FAKES: "1", BAKERY_FIXED_NOW: "tomorrow" })).toThrow(
        /BAKERY_FIXED_NOW/,
      );
    });
  });

  describe("Prague date and wall-clock time", () => {
    it("uses winter time (UTC+1) in winter", () => {
      const instant = new Date("2026-01-15T22:30:00Z");
      expect(pragueDate(instant)).toBe("2026-01-15"); // 23:30 in Prague, same day
      expect(pragueTime(instant)).toBe("23:30");
    });

    it("uses summer time (UTC+2) in summer", () => {
      const instant = new Date("2026-07-15T22:30:00Z");
      expect(pragueDate(instant)).toBe("2026-07-16"); // 00:30 in Prague, next day
      expect(pragueTime(instant)).toBe("00:30");
    });

    it("jumps from 01:59 to 03:00 when the clocks go forward (2026-03-29)", () => {
      expect(pragueTime(new Date("2026-03-29T00:59:00Z"))).toBe("01:59");
      expect(pragueTime(new Date("2026-03-29T01:00:00Z"))).toBe("03:00");
      expect(pragueDate(new Date("2026-03-29T01:00:00Z"))).toBe("2026-03-29");
    });

    it("repeats 02:xx when the clocks go back (2026-10-25)", () => {
      expect(pragueTime(new Date("2026-10-25T00:30:00Z"))).toBe("02:30"); // still summer time
      expect(pragueTime(new Date("2026-10-25T01:30:00Z"))).toBe("02:30"); // winter time
      expect(pragueTime(new Date("2026-10-25T02:00:00Z"))).toBe("03:00");
    });

    it("moves the date at Prague midnight, not at UTC midnight", () => {
      expect(pragueDate(new Date("2026-12-31T22:59:00Z"))).toBe("2026-12-31");
      expect(pragueDate(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
    });

    it("defaults to the clock's now", () => {
      setNow("2026-07-15T22:30:00Z");
      expect(pragueDate()).toBe("2026-07-16");
      expect(pragueTime()).toBe("00:30");
    });
  });

  describe("pragueInstant", () => {
    it("turns a winter wall-clock time (UTC+1) into an instant", () => {
      expect(pragueInstant("2026-12-01", "10:00").toISOString()).toBe("2026-12-01T09:00:00.000Z");
    });

    it("turns a summer wall-clock time (UTC+2) into an instant", () => {
      expect(pragueInstant("2026-07-15", "14:30").toISOString()).toBe("2026-07-15T12:30:00.000Z");
    });

    it("is the inverse of pragueDate and pragueTime", () => {
      for (const [date, time] of [["2026-03-29", "03:00"], ["2026-10-25", "09:15"], ["2027-01-01", "00:00"]]) {
        const instant = pragueInstant(date, time);
        expect([pragueDate(instant), pragueTime(instant)]).toEqual([date, time]);
      }
    });

    it("handles the day the clocks go forward (2026-03-29): 06:00 is already summer time", () => {
      expect(pragueInstant("2026-03-29", "06:00").toISOString()).toBe("2026-03-29T04:00:00.000Z");
      expect(pragueInstant("2026-03-28", "06:00").toISOString()).toBe("2026-03-28T05:00:00.000Z");
    });

    it("handles the day the clocks go back (2026-10-25): 06:00 is already winter time", () => {
      expect(pragueInstant("2026-10-25", "06:00").toISOString()).toBe("2026-10-25T05:00:00.000Z");
      expect(pragueInstant("2026-10-24", "06:00").toISOString()).toBe("2026-10-24T04:00:00.000Z");
    });

    it("takes the earlier instant for a time that happens twice", () => {
      expect(pragueInstant("2026-10-25", "02:30").toISOString()).toBe("2026-10-25T00:30:00.000Z");
    });

    it("falls back to the winter-time reading for a time that does not exist (02:30 on 2026-03-29)", () => {
      expect(pragueInstant("2026-03-29", "02:30").toISOString()).toBe("2026-03-29T01:30:00.000Z");
    });

    it("returns equal but separate Date objects on repeated calls", () => {
      const first = pragueInstant("2026-12-01", "10:00");
      const second = pragueInstant("2026-12-01", "10:00");
      expect(second).toEqual(first);
      expect(second).not.toBe(first);
      first.setTime(0);
      expect(pragueInstant("2026-12-01", "10:00").toISOString()).toBe("2026-12-01T09:00:00.000Z");
    });

    it("keeps answering right after many different times (the memo is bounded)", () => {
      for (let day = 0; day < 6_000; day++) pragueInstant(addDays("2026-01-01", day % 700), `${String(day % 24).padStart(2, "0")}:${String(day % 60).padStart(2, "0")}`);
      expect(pragueInstant("2026-07-15", "14:30").toISOString()).toBe("2026-07-15T12:30:00.000Z");
    });
  });

  describe("calendar helpers", () => {
    it("adds days to a date, across month and year ends", () => {
      expect(addDays("2026-12-01", 13)).toBe("2026-12-14");
      expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
      expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    });

    it("adds days across the clock changes without drifting", () => {
      expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
      expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    });

    it("gives the ISO weekday: Monday is 1, Sunday is 7", () => {
      expect(isoWeekday("2026-12-01")).toBe(2); // Tuesday
      expect(isoWeekday("2026-12-05")).toBe(6);
      expect(isoWeekday("2026-12-06")).toBe(7);
      expect(isoWeekday("2026-12-07")).toBe(1);
    });
  });

  describe("clockTimeOf", () => {
    it("pads a one-digit hour, as a browser without a time input sends it", () => {
      expect(clockTimeOf("6:00")).toBe("06:00");
      expect(clockTimeOf("9:30")).toBe("09:30");
    });

    it("leaves everything else as it is", () => {
      expect(clockTimeOf("06:00")).toBe("06:00");
      expect(clockTimeOf("24:00")).toBe("24:00");
      expect(clockTimeOf("abc")).toBe("abc");
      expect(clockTimeOf("")).toBe("");
    });
  });

  describe("isCalendarDate", () => {
    it("takes real dates written YYYY-MM-DD", () => {
      expect(isCalendarDate("2026-12-01")).toBe(true);
      expect(isCalendarDate("2028-02-29")).toBe(true);
    });

    it("refuses days that do not exist and other writings", () => {
      for (const text of ["2026-02-30", "2027-02-29", "2026-13-01", "2026-12-1", "1.12.2026", "", "tomorrow"]) {
        expect(isCalendarDate(text), text).toBe(false);
      }
    });

    it("refuses year 0000: a valid JS date that Postgres does not have", () => {
      expect(isCalendarDate("0000-06-15")).toBe(false);
      expect(isCalendarDate("0001-01-01")).toBe(true);
    });
  });
});
