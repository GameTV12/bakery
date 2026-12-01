import { describe, expect, it } from "vitest";
import { DEMO_CATALOG, DEMO_SETTINGS } from "./demo-data";
import { DEMO_HISTORY_DAYS, demoRunResults } from "./demo-history";

const TODAY = "2026-12-01";
const PRODUCTS = DEMO_CATALOG.flatMap((category) => category.products);
const results = () => demoRunResults(TODAY, PRODUCTS, DEMO_SETTINGS);

// Own helpers, so the test does not share code with the module.
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

describe("the demo history of Run Results", () => {
  it("is the same every time: nothing in it is random", () => {
    expect(results()).toEqual(results());
  });

  it("covers the 56 days before today and nothing else", () => {
    const dates = [...new Set(results().map((r) => r.bakeDate))].sort();
    expect(DEMO_HISTORY_DAYS).toBe(56);
    expect(dates).toHaveLength(56);
    expect(dates[0]).toBe("2026-10-06");
    expect(dates.at(-1)).toBe("2026-11-30");
  });

  it("has a result for every run of every Product that is baked ahead, on each day it bakes, and none for a cake", () => {
    const rows = results();
    const bakedAhead = PRODUCTS.filter((p) => !p.madeToOrder);
    expect(rows.some((r) => PRODUCTS.find((p) => p.slug === r.slug)!.madeToOrder)).toBe(false);
    for (const product of bakedAhead) {
      for (const run of product.runs) {
        const days = rows.filter((r) => r.slug === product.slug && r.ovenTime === run.ovenTime).map((r) => weekdayOf(r.bakeDate));
        // 8 weeks: a run of n weekdays a week has 8 * n days (or one more or less of a weekday: exactly 8 of each).
        expect(days, `${product.slug} ${run.ovenTime}`).toHaveLength(8 * run.weekdays.length);
        expect(new Set(days)).toEqual(new Set(run.weekdays));
      }
    }
  });

  it("gives each run the numbers it has: the pieces for the counter are the Counter Stock", () => {
    for (const row of results()) {
      const run = PRODUCTS.find((p) => p.slug === row.slug)!.runs.find((r) => r.ovenTime === row.ovenTime)!;
      expect(row.counterStock).toBe(run.counterStock);
      expect(row.counterPieces).toBe(run.counterStock);
      expect(row.counterPieces).toBeGreaterThan(0);
    }
  });

  it("has exactly one of the leftover and the sold-out time, in range", () => {
    for (const row of results()) {
      expect((row.leftover === null) !== (row.soldOutAt === null), `${row.slug} ${row.bakeDate}`).toBe(true);
      if (row.leftover !== null) {
        expect(row.leftover).toBeGreaterThanOrEqual(0);
        expect(row.leftover).toBeLessThanOrEqual(row.counterPieces);
      } else {
        const from = Math.max(minutes(DEMO_SETTINGS.opensAt), minutes(row.ovenTime));
        const time = minutes(row.soldOutAt!);
        expect(time).toBeGreaterThanOrEqual(from);
        expect(time).toBeLessThanOrEqual(minutes(DEMO_SETTINGS.closesAt));
        expect(time % 15).toBe(0);
      }
    }
  });

  it("sells the 06:00 Rohlíky out around 11:00 and leaves about 40% of the 06:00 Housky", () => {
    const rohliky = results().filter((r) => r.slug === "rohlik" && r.ovenTime === "06:00");
    expect(rohliky.every((r) => r.soldOutAt !== null)).toBe(true);
    const meanTime = rohliky.reduce((sum, r) => sum + minutes(r.soldOutAt!), 0) / rohliky.length;
    expect(meanTime).toBeGreaterThan(minutes("10:00"));
    expect(meanTime).toBeLessThan(minutes("12:00"));

    const housky = results().filter((r) => r.slug === "houska" && r.ovenTime === "06:00");
    expect(housky.every((r) => r.leftover !== null)).toBe(true);
    const share = housky.reduce((sum, r) => sum + r.leftover! / r.counterPieces, 0) / housky.length;
    expect(share).toBeGreaterThan(0.33);
    expect(share).toBeLessThan(0.47);
  });

  it("has some runs that sell out, some that leave a little and some that leave a lot", () => {
    const rows = results();
    expect(rows.filter((r) => r.soldOutAt !== null).length).toBeGreaterThan(rows.length / 10);
    expect(rows.filter((r) => r.leftover !== null && r.leftover / r.counterPieces > 0.3).length).toBeGreaterThan(rows.length / 10);
    expect(rows.filter((r) => r.leftover !== null && r.leftover / r.counterPieces <= 0.3).length).toBeGreaterThan(rows.length / 20);
  });

  it("moves with today: another day is another window, the same weekday gives the same shape", () => {
    expect(demoRunResults("2026-12-08", PRODUCTS, DEMO_SETTINGS).map((r) => r.bakeDate).sort()[0]).toBe("2026-10-13");
  });
});
