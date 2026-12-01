import { describe, expect, it } from "vitest";
import { COUNTER_STOCK_MAX } from "@/schedule/fields";
import { type DayResult, suggestCounterStock } from "./suggestion";

const MORNING = { ovenTime: "06:00", opensAt: "09:00", closesAt: "21:00" };

/** A day whose run had a Counter Stock of 60 and all of it left for the counter. */
const left = (leftover: number, over: Partial<DayResult> = {}): DayResult => ({
  counterStock: 60,
  counterPieces: 60,
  leftover,
  soldOutAt: null,
  ...over,
});
const soldOut = (soldOutAt: string, over: Partial<DayResult> = {}): DayResult => ({
  counterStock: 60,
  counterPieces: 60,
  leftover: null,
  soldOutAt,
  ...over,
});

describe("the suggestion of a Counter Stock", () => {
  // Selling time of a morning run: 09:00-21:00, 12 hours. Sold out at T: demand = pieces * (1 + 0.5 * share of the hours left at T).
  it.each<[string, DayResult[], { ovenTime: string; opensAt: string; closesAt: string }, number | null]>([
    ["sold out at 11:00 (10 of 12 hours left): more than the 60", [soldOut("11:00"), soldOut("11:00")], MORNING, 85],
    ["40% left (24 of 60): less than the 60", [left(24), left(24)], MORNING, 36],
    ["sold out at closing: unchanged", [soldOut("21:00"), soldOut("21:00")], MORNING, 60],
    ["sold out at opening: all the hours were left", [soldOut("09:00"), soldOut("09:00")], MORNING, 90],
    ["sold out before opening counts as at opening", [soldOut("08:00"), soldOut("08:00")], MORNING, 90],
    ["nothing left over and no time: the number sold", [left(0), left(0)], MORNING, 60],
    ["everything left: nothing sold", [left(60), left(60)], MORNING, 0],
    [
      "late Reservations took 10 from the Counter Stock: they count as demand",
      [left(10, { counterPieces: 50 }), left(10, { counterPieces: 50 })],
      MORNING,
      50,
    ],
    [
      "late Reservations and sold out at closing: the 10 pieces are demand too",
      [soldOut("21:00", { counterPieces: 50 }), soldOut("21:00", { counterPieces: 50 })],
      MORNING,
      60,
    ],
    [
      "late Reservations and sold out at 20:00 (1 of 12 hours left)",
      [soldOut("20:00", { counterPieces: 50 }), soldOut("20:00", { counterPieces: 50 })],
      MORNING,
      62,
    ],
    [
      "a late cancellation put 10 pieces on the counter (70 for a Counter Stock of 60): nothing is subtracted",
      [left(20, { counterPieces: 70 }), left(20, { counterPieces: 70 })],
      MORNING,
      50,
    ],
    [
      "an afternoon run at 14:30 sold out at 17:00 (4 of 6.5 hours left)",
      [soldOut("17:00", { counterStock: 40, counterPieces: 40 }), soldOut("17:00", { counterStock: 40, counterPieces: 40 })],
      { ovenTime: "14:30", opensAt: "09:00", closesAt: "21:00" },
      52,
    ],
    [
      "a run that comes out after closing has no selling time: sold out counts as at closing",
      [soldOut("21:00", { counterStock: 20, counterPieces: 20 }), soldOut("21:00", { counterStock: 20, counterPieces: 20 })],
      { ovenTime: "22:00", opensAt: "09:00", closesAt: "21:00" },
      20,
    ],
    [
      "mixed weeks: sold out at 11:00 (85), 12 left (48), sold out at closing (60), none left (60)",
      [soldOut("11:00"), left(12), soldOut("21:00"), left(0)],
      MORNING,
      63,
    ],
    ["days with different Counter Stocks are each read against their own", [left(10, { counterStock: 100, counterPieces: 100 }), left(0)], MORNING, 75],
    ["two days are enough", [left(30), left(30)], MORNING, 30],
    ["no result: nothing to say", [], MORNING, null],
    ["one result is one odd day: nothing to say", [soldOut("09:00")], MORNING, null],
    [
      "never above the largest Counter Stock",
      [soldOut("09:00", { counterStock: COUNTER_STOCK_MAX, counterPieces: COUNTER_STOCK_MAX }), soldOut("09:00", { counterStock: COUNTER_STOCK_MAX, counterPieces: COUNTER_STOCK_MAX })],
      MORNING,
      COUNTER_STOCK_MAX,
    ],
  ])("%s", (_name, results, run, expected) => {
    expect(suggestCounterStock(results, run)).toBe(expected);
  });
});
