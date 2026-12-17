import { describe, expect, it } from "vitest";
import {
  type AvailabilityInput,
  type CartLine,
  earliestPickup,
  fitsAt,
  fittingTimes,
  hasFittingTime,
  isBookable,
  isPickupTime,
  type Pickup,
  type ReservedItem,
  pickupTimes,
  planCart,
  type RunOverride,
  runFor,
  runOfDay,
  runsOn,
  type ScheduleEntry,
  servingRun,
} from "./availability";

// Every test builds its own small schedule. Dates: 2026-12-01 is a Tuesday (ISO weekday 2).

const HOURS = { opensAt: "09:00", closesAt: "21:00" };

function inputAt(now: string, over: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    schedule: [],
    reserved: [],
    overrides: [],
    ...HOURS,
    afterCutoffSharePercent: 50,
    now: new Date(now),
    ...over,
  };
}

describe("pickupTimes", () => {
  it("runs from opening to 15 minutes before closing in 15-minute steps", () => {
    const times = pickupTimes(HOURS);
    expect(times).toHaveLength(48);
    expect(times.slice(0, 3)).toEqual(["09:00", "09:15", "09:30"]);
    expect(times.at(-1)).toBe("20:45");
  });

  it("follows other opening hours", () => {
    expect(pickupTimes({ opensAt: "07:30", closesAt: "08:30" })).toEqual(["07:30", "07:45", "08:00", "08:15"]);
  });

  it("gives a copy that a caller can change without changing the next answer", () => {
    pickupTimes(HOURS).length = 0;
    expect(pickupTimes(HOURS)).toHaveLength(48);
    expect(pickupTimes({ opensAt: "07:30", closesAt: "08:30" })).toHaveLength(4);
  });
});

describe("isPickupTime", () => {
  it.each([
    ["09:00", true],
    ["12:15", true],
    ["20:45", true],
    ["08:45", false],
    ["21:00", false],
    ["09:10", false],
    ["9:00", false],
    ["", false],
  ])("%j is %s", (time, expected) => {
    expect(isPickupTime(time, HOURS)).toBe(expected);
  });
});

describe("isBookable", () => {
  const now = "2026-12-01T10:00:00+01:00";
  const at = (date: string, time: string): Pickup => ({ date, time });

  it.each([
    ["the current minute, when now is exactly on the slot", at("2026-12-01", "10:00"), true],
    ["a later slot today", at("2026-12-01", "10:15"), true],
    ["a slot earlier today", at("2026-12-01", "09:45"), false],
    ["tomorrow morning", at("2026-12-02", "09:00"), true],
    ["yesterday", at("2026-11-30", "15:00"), false],
    ["the 14th day, today + 13", at("2026-12-14", "20:45"), true],
    ["the day after that", at("2026-12-15", "09:00"), false],
    ["a time outside the slots", at("2026-12-02", "08:45"), false],
    ["a time off the 15-minute grid", at("2026-12-02", "09:10"), false],
    ["a date that is not a date", at("tomorrow", "09:00"), false],
    ["a date with a tail", at("2026-12-05x", "09:00"), false],
    ["a date that does not exist", at("2026-02-30", "09:00"), false],
    ["an empty date", at("", "09:00"), false],
  ])("%s", (_name, pickup, expected) => {
    expect(isBookable(inputAt(now), pickup)).toBe(expected);
  });

  it("is not bookable when the slot began a few seconds ago", () => {
    expect(isBookable(inputAt("2026-12-01T10:00:30+01:00"), at("2026-12-01", "10:00"))).toBe(false);
  });

  it("uses the Prague date, not the UTC date (23:30 in Prague is 22:30 UTC)", () => {
    // Late evening: nothing left today, and "today" is still 2026-12-01 in Prague.
    const late = inputAt("2026-12-01T22:30:00Z");
    expect(isBookable(late, at("2026-12-01", "20:45"))).toBe(false);
    expect(isBookable(late, at("2026-12-14", "09:00"))).toBe(true);
    expect(isBookable(late, at("2026-12-15", "09:00"))).toBe(false);
  });

  it("uses the Prague date just after midnight in summer (22:30 UTC is 00:30 next day)", () => {
    const early = inputAt("2026-07-15T22:30:00Z");
    expect(isBookable(early, at("2026-07-16", "09:00"))).toBe(true);
    expect(isBookable(early, at("2026-07-15", "09:00"))).toBe(false);
    expect(isBookable(early, at("2026-07-29", "09:00"))).toBe(true);
    expect(isBookable(early, at("2026-07-30", "09:00"))).toBe(false);
  });
});

describe("servingRun", () => {
  const runs = [
    { name: "morning", weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00" },
    { name: "afternoon", weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "14:30" },
    { name: "weekdays only", weekdays: [1, 2, 3, 4, 5], ovenTime: "11:00" },
  ];
  const nameAt = (date: string, time: string) => servingRun(runs, date, time)?.name;

  it("takes the latest run that comes out at or before the pickup time", () => {
    expect(nameAt("2026-12-01", "09:00")).toBe("morning");
    expect(nameAt("2026-12-01", "14:45")).toBe("afternoon");
  });

  it("uses the run itself when the pickup is exactly at its oven time, and the previous run one minute earlier", () => {
    expect(nameAt("2026-12-01", "14:30")).toBe("afternoon");
    expect(nameAt("2026-12-01", "14:29")).toBe("weekdays only");
  });

  it("only considers runs of that weekday (2026-12-05 is a Saturday)", () => {
    expect(nameAt("2026-12-05", "12:00")).toBe("morning");
    expect(nameAt("2026-12-04", "12:00")).toBe("weekdays only");
  });

  it("has no run before the first oven time of the day, and takes nothing from the day before", () => {
    expect(nameAt("2026-12-01", "05:59")).toBeUndefined();
    expect(servingRun([{ weekdays: [1], ovenTime: "10:00" }], "2026-12-01", "20:45")).toBeUndefined(); // Tuesday
  });
});

const DAILY = [1, 2, 3, 4, 5, 6, 7];
const ROHLIK = 1;
const HOUSKA = 2;

function entry(over: Partial<ScheduleEntry> & { ovenTime: string }): ScheduleEntry {
  return { productId: ROHLIK, weekdays: DAILY, cutoffHours: 2, counterStock: 60, ...over };
}

function reserved(quantity: number, reservedAt: string, over: Partial<ReservedItem> = {}): ReservedItem {
  return { productId: ROHLIK, bakeDate: "2026-12-01", ovenTime: "14:30", quantity, reservedAt: new Date(reservedAt), ...over };
}

describe("runFor", () => {
  // The 14:30 rohlík run on Tuesday 2026-12-01 has its Cutoff 2 hours earlier, at 12:30.
  const schedule = [entry({ ovenTime: "06:00", cutoffHours: 12, counterStock: 120 }), entry({ ovenTime: "14:30" })];
  const pickup = { date: "2026-12-01", time: "15:30" };
  const runAt = (now: string, items: ReservedItem[] = [], over: Partial<AvailabilityInput> = {}) =>
    runFor(inputAt(now, { schedule, reserved: items, ...over }), ROHLIK, pickup);

  it("describes the serving run: bake date, oven time, Cutoff and Counter Stock", () => {
    const run = runAt("2026-12-01T10:00:00+01:00");
    expect(run).toMatchObject({ productId: ROHLIK, bakeDate: "2026-12-01", ovenTime: "14:30", counterStock: 60 });
    expect(run?.cutoffAt.toISOString()).toBe("2026-12-01T11:30:00.000Z"); // 12:30 in Prague
  });

  it("is null when the Product has no run at or before the pickup, or no run at all", () => {
    const input = inputAt("2026-12-01T10:00:00+01:00", { schedule });
    expect(runFor(input, ROHLIK, { date: "2026-12-01", time: "05:45" })).toBeNull();
    expect(runFor(input, HOUSKA, pickup)).toBeNull();
  });

  it("counts the pieces reserved before the Cutoff and leaves the run's total to the Bake Plan", () => {
    const items = [reserved(3, "2026-11-30T10:00:00+01:00"), reserved(5, "2026-12-01T08:00:00+01:00")];
    const run = runAt("2026-12-01T10:00:00+01:00", items);
    expect(run).toMatchObject({ reservedBeforeCutoff: 8, reservedAfterCutoff: 0, available: null });
    expect(run).not.toHaveProperty("total"); // what the oven bakes (60 + 8 = 68) is the Bake Plan's number
  });

  it("lets a Reservation one minute before the Cutoff add to the run, and not one at the Cutoff", () => {
    expect(runAt("2026-12-01T12:29:00+01:00")?.available).toBeNull();
    expect(runAt("2026-12-01T12:30:00+01:00")?.available).toBe(30); // 50% of 60
    expect(runAt("2026-12-01T12:31:00+01:00")?.available).toBe(30);
  });

  it("counts a piece reserved exactly at the Cutoff as after it", () => {
    const run = runAt("2026-12-01T13:00:00+01:00", [
      reserved(4, "2026-12-01T12:29:59+01:00"),
      reserved(6, "2026-12-01T12:30:00+01:00"),
    ]);
    expect(run).toMatchObject({ reservedBeforeCutoff: 4, reservedAfterCutoff: 6, available: 24 });
  });

  it.each([
    ["50% of 25 rounds down to 12", 25, 50, 12],
    ["0% allows nothing after the Cutoff", 60, 0, 0],
    ["100% allows the whole Counter Stock", 25, 100, 25],
    ["Counter Stock 0 allows nothing after the Cutoff", 0, 50, 0],
    ["a share that gives under one piece rounds to 0", 1, 50, 0],
  ])("after the Cutoff: %s", (_name, counterStock, share, expected) => {
    const run = runFor(
      inputAt("2026-12-01T13:00:00+01:00", { schedule: [entry({ ovenTime: "14:30", counterStock })], afterCutoffSharePercent: share }),
      ROHLIK,
      pickup,
    );
    expect(run?.available).toBe(expected);
  });

  it("counts pieces already reserved after the Cutoff toward the share, and pieces before it do not", () => {
    const items = [
      reserved(8, "2026-12-01T08:00:00+01:00"), // before the Cutoff: on top, not in the share
      reserved(10, "2026-12-01T12:40:00+01:00"), // after the Cutoff: uses 10 of the 30
    ];
    expect(runAt("2026-12-01T13:00:00+01:00", items)?.available).toBe(20);
  });

  it("never goes below 0 when the share is already used up", () => {
    const run = runAt("2026-12-01T13:00:00+01:00", [reserved(45, "2026-12-01T12:40:00+01:00")]);
    expect(run?.available).toBe(0);
  });

  it("counts only the items of this Product, bake date and oven time", () => {
    const items = [
      reserved(5, "2026-12-01T08:00:00+01:00", { productId: HOUSKA }),
      reserved(6, "2026-12-01T08:00:00+01:00", { bakeDate: "2026-12-02" }),
      reserved(7, "2026-12-01T08:00:00+01:00", { ovenTime: "06:00" }),
      reserved(2, "2026-12-01T08:00:00+01:00"),
    ];
    expect(runAt("2026-12-01T10:00:00+01:00", items)).toMatchObject({ reservedBeforeCutoff: 2 });
  });

  it("takes the Cutoff in elapsed hours: 24 h before a 06:00 run on 2026-03-29 is 05:00 the day before", () => {
    const input = inputAt("2026-03-20T10:00:00+01:00", { schedule: [entry({ ovenTime: "06:00", cutoffHours: 24 })] });
    const run = runFor(input, ROHLIK, { date: "2026-03-29", time: "09:00" });
    expect(run?.cutoffAt.toISOString()).toBe("2026-03-28T04:00:00.000Z"); // 05:00 in Prague (UTC+1)
  });

  it("takes the Cutoff in elapsed hours: 24 h before a 06:00 run on 2026-10-25 is 07:00 the day before", () => {
    const input = inputAt("2026-10-20T10:00:00+02:00", { schedule: [entry({ ovenTime: "06:00", cutoffHours: 24 })] });
    const run = runFor(input, ROHLIK, { date: "2026-10-25", time: "09:00" });
    expect(run?.cutoffAt.toISOString()).toBe("2026-10-24T05:00:00.000Z"); // 07:00 in Prague (UTC+2)
  });
});

describe("runFor with inputs that share the schedule", () => {
  const schedule = [entry({ ovenTime: "14:30" })];
  const pickup = { date: "2026-12-01", time: "15:30" };
  const NOW = "2026-12-01T13:00:00+01:00";

  it("sees each input's own reserved items and overrides", () => {
    const a = inputAt(NOW, { schedule, reserved: [reserved(10, "2026-12-01T12:40:00+01:00")] });
    const b = inputAt(NOW, { schedule, reserved: [reserved(20, "2026-12-01T12:40:00+01:00")], overrides: [override({ counterStock: 100 })] });
    const c = inputAt(NOW, { schedule });
    expect(runFor(a, ROHLIK, pickup)).toMatchObject({ reservedAfterCutoff: 10, counterStock: 60, available: 20 });
    expect(runFor(b, ROHLIK, pickup)).toMatchObject({ reservedAfterCutoff: 20, counterStock: 100, available: 30 });
    expect(runFor(c, ROHLIK, pickup)).toMatchObject({ reservedAfterCutoff: 0, counterStock: 60, available: 30 });
    expect(runFor(a, ROHLIK, pickup)).toMatchObject({ reservedAfterCutoff: 10 });
  });

  it("takes the first override row when two rows name the same run", () => {
    const input = inputAt(NOW, { schedule, overrides: [override({ counterStock: 10 }), override({ counterStock: 90 })] });
    expect(runFor(input, ROHLIK, pickup)?.counterStock).toBe(10);
    expect(runOfDay(schedule[0], "2026-12-01", input.overrides).counterStock).toBe(10);
  });

  it("lets the later entry win at an equal oven time", () => {
    const input = inputAt(NOW, { schedule: [entry({ ovenTime: "14:30", counterStock: 10 }), entry({ ovenTime: "14:30", counterStock: 20 })] });
    expect(runFor(input, ROHLIK, pickup)?.counterStock).toBe(20);
  });
});

function override(over: Partial<RunOverride> = {}): RunOverride {
  return { productId: ROHLIK, bakeDate: "2026-12-01", ovenTime: "14:30", counterStock: 40, cutoffHours: null, ...over };
}

describe("runOfDay", () => {
  const standard = entry({ ovenTime: "14:30", cutoffHours: 2, counterStock: 60 });

  it("is the entry itself when the day has no numbers of its own", () => {
    expect(runOfDay(standard, "2026-12-01", [])).toBe(standard);
  });

  it("gives the entry with the day's Counter Stock, and keeps its Cutoff when the day's is null", () => {
    expect(runOfDay(standard, "2026-12-01", [override({ counterStock: 40 })])).toEqual({
      ...standard,
      counterStock: 40,
      cutoffHours: 2,
    });
  });

  it("gives the day's Cutoff when it has one", () => {
    expect(runOfDay(standard, "2026-12-01", [override({ counterStock: 100, cutoffHours: 1 })])).toMatchObject({
      counterStock: 100,
      cutoffHours: 1,
    });
  });

  it.each([
    ["another day", { bakeDate: "2026-12-02" }],
    ["another oven time", { ovenTime: "06:00" }],
    ["another Product", { productId: HOUSKA }],
  ])("ignores the numbers of %s", (_name, other) => {
    expect(runOfDay(standard, "2026-12-01", [override(other)])).toBe(standard);
  });
});

describe("runsOn", () => {
  const early = entry({ ovenTime: "06:00", counterStock: 120 });
  const afternoon = entry({ ovenTime: "14:30", counterStock: 60 });
  const houska = entry({ productId: HOUSKA, ovenTime: "06:00", counterStock: 100 });

  it("lists the runs of the weekday, in the order of the schedule", () => {
    const wednesdayOnly = entry({ ovenTime: "07:00", weekdays: [3] });
    expect(runsOn([afternoon, wednesdayOnly, houska, early], "2026-12-01", [])).toEqual([afternoon, houska, early]);
  });

  it("has one run per Product and oven time: the last row wins", () => {
    const first = entry({ ovenTime: "14:30", counterStock: 10 });
    const second = entry({ ovenTime: "14:30", counterStock: 20 });
    expect(runsOn([first, houska, second], "2026-12-01", []).map((e) => e.counterStock)).toEqual([100, 20]);
  });

  it("with several entries of one Product, a later entry replaces an earlier one at the same oven time only", () => {
    const first = entry({ ovenTime: "14:30", counterStock: 10 });
    const second = entry({ ovenTime: "14:30", counterStock: 20 });
    const third = entry({ ovenTime: "14:30", counterStock: 30 });
    const other = entry({ ovenTime: "16:00", counterStock: 5 });
    expect(runsOn([first, second, houska, other, third], "2026-12-01", [])).toEqual([houska, other, third]);
  });

  it("gives every run the day's own numbers", () => {
    const runs = runsOn([early, afternoon], "2026-12-01", [override({ counterStock: 40 })]);
    expect(runs.map((e) => e.counterStock)).toEqual([120, 40]);
  });
});

describe("runFor with a day's own numbers", () => {
  const schedule = [entry({ ovenTime: "06:00", cutoffHours: 12, counterStock: 120 }), entry({ ovenTime: "14:30" })];
  const afterCutoff = "2026-12-01T13:00:00+01:00"; // the 14:30 run's Cutoff is 12:30
  const runWith = (overrides: RunOverride[], date = "2026-12-01", now = afterCutoff) =>
    runFor(inputAt(now, { schedule, overrides }), ROHLIK, { date, time: "15:30" });

  it("changes the Counter Stock and so the share after the Cutoff, on that day only", () => {
    expect(runWith([override({ counterStock: 40 })])).toMatchObject({ counterStock: 40, available: 20 });
    expect(runWith([override({ counterStock: 40 })], "2026-12-02", "2026-12-02T13:00:00+01:00")).toMatchObject({
      counterStock: 60,
      available: 30,
    });
  });

  it("leaves another oven time and another Product alone", () => {
    const others = [override({ ovenTime: "06:00" }), override({ productId: HOUSKA })];
    expect(runWith(others)).toMatchObject({ counterStock: 60, available: 30 });
  });

  it("keeps the entry's Cutoff when the day has none of its own", () => {
    expect(runWith([override({ cutoffHours: null })])?.cutoffAt.toISOString()).toBe("2026-12-01T11:30:00.000Z"); // 12:30
  });

  it("moves the Cutoff to the day's own one", () => {
    const run = runWith([override({ counterStock: 100, cutoffHours: 1 })]); // Cutoff 13:30, so 13:00 is still before it
    expect(run?.cutoffAt.toISOString()).toBe("2026-12-01T12:30:00.000Z");
    expect(run?.available).toBeNull();
  });
});

describe("earliestPickup", () => {
  const CAKE = 3;
  const schedule = [
    entry({ ovenTime: "06:00", cutoffHours: 12, counterStock: 120 }),
    entry({ ovenTime: "14:30" }),
    // A made-to-order cake: no Counter Stock and a Cutoff 3 days ahead.
    entry({ productId: CAKE, ovenTime: "08:00", cutoffHours: 72, counterStock: 0 }),
  ];
  const line = (productId: number, quantity = 1): CartLine => ({ productId, quantity });
  const earliest = (now: string, lines: CartLine[], from?: Pickup, over: Partial<AvailabilityInput> = {}) =>
    earliestPickup(inputAt(now, { schedule, ...over }), lines, from);

  it("is the current slot when its run has Counter Stock left", () => {
    expect(earliest("2026-12-01T10:00:00+01:00", [line(ROHLIK)])).toEqual({ date: "2026-12-01", time: "10:00" });
  });

  it("is the next slot when now is a few seconds into the current one", () => {
    expect(earliest("2026-12-01T10:00:30+01:00", [line(ROHLIK)])).toEqual({ date: "2026-12-01", time: "10:15" });
  });

  it("is opening time tomorrow when today is over", () => {
    expect(earliest("2026-12-01T21:30:00+01:00", [line(ROHLIK)])).toEqual({ date: "2026-12-02", time: "09:00" });
  });

  it("is opening time when the Prague day has started but the bakery is not open yet", () => {
    expect(earliest("2026-12-01T05:00:00+01:00", [line(ROHLIK)])).toEqual({ date: "2026-12-01", time: "09:00" });
  });

  it("offers the next run when a quantity is more than the share left: 100 rohlíky at 10:00 are ready at 14:30", () => {
    // The 06:00 run is past its Cutoff and has 60 left; the 14:30 run still takes any quantity.
    expect(earliest("2026-12-01T10:00:00+01:00", [line(ROHLIK, 100)])).toEqual({ date: "2026-12-01", time: "14:30" });
  });

  it("offers another day when no later run can take the quantity: 100 rohlíky at 13:00 wait until tomorrow", () => {
    // 13:00: the 06:00 run has 60 left and the 14:30 run (past its Cutoff) has 30.
    expect(earliest("2026-12-01T13:00:00+01:00", [line(ROHLIK, 100)])).toEqual({ date: "2026-12-02", time: "09:00" });
    expect(earliest("2026-12-01T13:00:00+01:00", [line(ROHLIK, 60)])).toEqual({ date: "2026-12-01", time: "13:00" });
  });

  it("skips a run whose share is used up", () => {
    // 60 pieces reserved after the 06:00 Cutoff use up its whole share of 60.
    const reservedMorning = [reserved(60, "2026-12-01T09:00:00+01:00", { ovenTime: "06:00" })];
    expect(earliest("2026-12-01T13:00:00+01:00", [line(ROHLIK)], undefined, { reserved: reservedMorning })).toEqual({
      date: "2026-12-01",
      time: "14:30",
    });
  });

  it("starts looking at the given pickup (the offer after a pickup that does not work)", () => {
    const from = { date: "2026-12-01", time: "12:00" };
    expect(earliest("2026-12-01T10:00:00+01:00", [line(ROHLIK)], from)).toEqual(from);
    expect(earliest("2026-12-01T10:00:00+01:00", [line(ROHLIK, 100)], from)).toEqual({ date: "2026-12-01", time: "14:30" });
  });

  it("never goes back before now, even when asked from an earlier pickup", () => {
    const from = { date: "2026-11-30", time: "09:00" };
    expect(earliest("2026-12-01T10:00:00+01:00", [line(ROHLIK)], from)).toEqual({ date: "2026-12-01", time: "10:00" });
  });

  it("can reserve a made-to-order cake one minute before its Cutoff: 2026-12-05 08:00 minus 72 h is 12-02 08:00", () => {
    expect(earliest("2026-12-02T07:59:00+01:00", [line(CAKE)])).toEqual({ date: "2026-12-05", time: "09:00" });
  });

  it("returns the next day for the cake at its Cutoff", () => {
    expect(earliest("2026-12-02T08:00:00+01:00", [line(CAKE)])).toEqual({ date: "2026-12-06", time: "09:00" });
  });

  it("is null when nothing in the next 14 days works", () => {
    expect(earliest("2026-12-01T10:00:00+01:00", [line(HOUSKA)])).toBeNull(); // no run at all
    const farAway = [entry({ productId: CAKE, ovenTime: "08:00", cutoffHours: 24 * 20, counterStock: 0 })];
    expect(earliestPickup(inputAt("2026-12-01T10:00:00+01:00", { schedule: farAway }), [line(CAKE)])).toBeNull();
  });

  it("needs every line to work at the same time", () => {
    expect(earliest("2026-12-01T10:00:00+01:00", [line(ROHLIK), line(CAKE)])).toEqual({ date: "2026-12-05", time: "09:00" });
    expect(earliest("2026-12-01T10:00:00+01:00", [line(ROHLIK), line(HOUSKA)])).toBeNull();
  });

  it("works on the day the clocks go forward: a 06:00 run on 2026-03-29 has its Cutoff at 05:00 on the 28th", () => {
    const run = [entry({ ovenTime: "06:00", cutoffHours: 24, counterStock: 10 })];
    const from = { date: "2026-03-29", time: "09:00" };
    // A minute before the Cutoff the run adds on top, so 20 pieces fit.
    expect(earliestPickup(inputAt("2026-03-28T04:59:00+01:00", { schedule: run }), [line(ROHLIK, 20)], from)).toEqual(from);
    // At the Cutoff the share is 5 pieces, so 20 pieces wait for the next day's run.
    expect(earliestPickup(inputAt("2026-03-28T05:00:00+01:00", { schedule: run }), [line(ROHLIK, 20)], from)).toEqual({
      date: "2026-03-30",
      time: "09:00",
    });
  });

  it("works on the day the clocks go back: a 06:00 run on 2026-10-25 has its Cutoff at 07:00 on the 24th", () => {
    const run = [entry({ ovenTime: "06:00", cutoffHours: 24, counterStock: 10 })];
    const from = { date: "2026-10-25", time: "09:00" };
    expect(earliestPickup(inputAt("2026-10-24T06:59:00+02:00", { schedule: run }), [line(ROHLIK, 20)], from)).toEqual(from);
    expect(earliestPickup(inputAt("2026-10-24T07:00:00+02:00", { schedule: run }), [line(ROHLIK, 20)], from)).toEqual({
      date: "2026-10-26",
      time: "09:00",
    });
  });
});

describe("fittingTimes", () => {
  // The 06:00 run has Counter Stock 120 and its Cutoff 12 h before; the 14:30 run has 60 and a 2 h Cutoff.
  const schedule = [
    entry({ ovenTime: "06:00", cutoffHours: 12, counterStock: 120 }),
    entry({ ovenTime: "14:30" }),
    entry({ productId: 3, ovenTime: "08:00", cutoffHours: 72, counterStock: 0 }),
  ];
  const line = (productId: number, quantity = 1): CartLine => ({ productId, quantity });
  const NOW = "2026-12-01T10:00:00+01:00";
  const fitting = (lines: CartLine[], date: string, now = NOW) => fittingTimes(inputAt(now, { schedule }), lines, date);

  it("is every time that is still ahead today when nothing needs to fit", () => {
    const times = fitting([], "2026-12-01");
    expect(times).toHaveLength(44);
    expect(times.slice(0, 2)).toEqual(["10:00", "10:15"]);
    expect(times.at(-1)).toBe("20:45");
  });

  it("is the whole day for a day whose Cutoffs are ahead", () => {
    const times = fitting([line(ROHLIK, 100)], "2026-12-02");
    expect(times).toHaveLength(48);
    expect(times[0]).toBe("09:00");
    expect(times.at(-1)).toBe("20:45");
  });

  it("is the times from the run that takes the quantity: 100 rohlíky at 10:00 today are ready from 14:30", () => {
    // The 06:00 run is past its Cutoff and has 60 left; the 14:30 run still takes any quantity.
    const times = fitting([line(ROHLIK, 100)], "2026-12-01");
    expect(times).toHaveLength(26);
    expect(times[0]).toBe("14:30");
    expect(times.at(-1)).toBe("20:45");
  });

  it("is only the times where every line fits", () => {
    // 100 rohlíky need the 14:30 run, and the second Product has one run only, at 16:00.
    const input = inputAt(NOW, { schedule: [...schedule, entry({ productId: HOUSKA, ovenTime: "16:00", cutoffHours: 1 })] });
    const times = fittingTimes(input, [line(ROHLIK, 100), line(HOUSKA, 1)], "2026-12-01");
    expect(times[0]).toBe("16:00");
    expect(times).toHaveLength(20);
  });

  it("is empty for a day when no time works, a past day, a day beyond 14 days and a Product nobody bakes", () => {
    expect(fitting([line(3)], "2026-12-01")).toEqual([]); // the cake needs 3 days
    expect(fitting([line(HOUSKA)], "2026-12-02")).toEqual([]);
    expect(fitting([], "2026-11-30")).toEqual([]);
    expect(fitting([], "2026-12-15")).toEqual([]);
    expect(fitting([], "tomorrow")).toEqual([]);
  });
});

describe("fitsAt and hasFittingTime", () => {
  const schedule = [
    entry({ ovenTime: "06:00", cutoffHours: 12, counterStock: 120 }),
    entry({ ovenTime: "14:30" }),
    entry({ productId: 3, ovenTime: "08:00", cutoffHours: 72, counterStock: 0 }),
  ];
  const line = (productId: number, quantity = 1): CartLine => ({ productId, quantity });
  const NOW = "2026-12-01T10:00:00+01:00";
  const input = inputAt(NOW, { schedule });
  const at = (date: string, time: string): Pickup => ({ date, time });

  it.each([
    ["a bookable pickup with no lines", [], at("2026-12-01", "10:00"), true],
    ["a slot in the past", [], at("2026-12-01", "09:45"), false],
    ["a time off the grid", [], at("2026-12-02", "09:10"), false],
    ["a day beyond 14 days", [], at("2026-12-15", "09:00"), false],
    ["a line that fits", [line(ROHLIK, 100)], at("2026-12-02", "09:00"), true],
    ["a line that does not fit yet today", [line(ROHLIK, 100)], at("2026-12-01", "14:00"), false],
    ["the same line once the 14:30 run serves", [line(ROHLIK, 100)], at("2026-12-01", "14:30"), true],
    ["a Product with no run at the pickup", [line(HOUSKA)], at("2026-12-02", "09:00"), false],
    ["one line of two that does not fit", [line(ROHLIK, 1), line(3)], at("2026-12-01", "20:45"), false],
    ["a date that is not a date", [], at("tomorrow", "09:00"), false],
  ])("fitsAt: %s", (_name, lines, pickup, expected) => {
    expect(fitsAt(input, lines, pickup)).toBe(expected);
  });

  it("fitsAt agrees with fittingTimes on every time of every bookable day", () => {
    const lines = [line(ROHLIK, 100)];
    for (let d = 0; d < 15; d++) {
      const date = `2026-12-${String(1 + d).padStart(2, "0")}`;
      const fitting = fittingTimes(input, lines, date);
      for (const time of pickupTimes(HOURS)) expect(fitsAt(input, lines, { date, time }), `${date} ${time}`).toBe(fitting.includes(time));
    }
  });

  it.each([
    ["a day with a fitting time", [line(ROHLIK, 100)], "2026-12-01", true],
    ["a day when nothing is left (the cake needs 3 days)", [line(3)], "2026-12-01", false],
    ["a day with no lines that is still ahead", [], "2026-12-01", true],
    ["a past day", [], "2026-11-30", false],
    ["a day beyond 14 days", [], "2026-12-15", false],
    ["a Product nobody bakes", [line(HOUSKA)], "2026-12-02", false],
    ["a date that is not a date", [], "tomorrow", false],
  ])("hasFittingTime: %s", (_name, lines, date, expected) => {
    expect(hasFittingTime(input, lines, date)).toBe(expected);
    expect(hasFittingTime(input, lines, date)).toBe(fittingTimes(input, lines, date).length > 0);
  });

  it("hasFittingTime is true for a day that has only its last slot", () => {
    expect(hasFittingTime(inputAt("2026-12-01T20:45:00+01:00", { schedule }), [], "2026-12-01")).toBe(true);
    expect(hasFittingTime(inputAt("2026-12-01T20:46:00+01:00", { schedule }), [], "2026-12-01")).toBe(false);
  });
});

describe("planCart", () => {
  const CAKE = 3;
  const OTHER_CAKE = 4;
  const schedule = [
    entry({ ovenTime: "06:00", cutoffHours: 12, counterStock: 120 }),
    entry({ ovenTime: "14:30" }),
    entry({ productId: CAKE, ovenTime: "08:00", cutoffHours: 72, counterStock: 0 }),
    entry({ productId: OTHER_CAKE, ovenTime: "08:00", cutoffHours: 72, counterStock: 0 }),
    entry({ productId: HOUSKA, ovenTime: "06:00", cutoffHours: 12, counterStock: 100 }),
  ];
  const now = "2026-12-01T10:00:00+01:00";
  const plan = (lines: CartLine[], chosen?: Pickup, at = now) => planCart(inputAt(at, { schedule }), lines, chosen);
  const rohlik = (quantity = 2): CartLine => ({ productId: ROHLIK, quantity });
  const cake: CartLine = { productId: CAKE, quantity: 1 };
  const otherCake: CartLine = { productId: OTHER_CAKE, quantity: 1 };
  const houska: CartLine = { productId: HOUSKA, quantity: 1 };
  const NOW_SLOT = { date: "2026-12-01", time: "10:00" };
  const CAKE_SLOT = { date: "2026-12-05", time: "09:00" };

  it("a rohlík for today and a cake that needs 4 days: the cake's day, set by the cake", () => {
    const result = plan([rohlik(), cake]);
    expect(result.earliest).toEqual(CAKE_SLOT);
    expect(result.setBy).toBe(CAKE);
    expect(result.pickup).toEqual(CAKE_SLOT);
    expect(result.lines.map((l) => [l.productId, l.earliest, l.ok])).toEqual([
      [ROHLIK, NOW_SLOT, true],
      [CAKE, CAKE_SLOT, true],
    ]);
  });

  it("offers to split it into a rohlík cart and a cake cart, each with its own earliest time", () => {
    const result = plan([rohlik(), cake]);
    expect(result.split).toEqual({ sooner: [rohlik()], later: [cake] });
    expect(plan(result.split!.sooner).earliest).toEqual(NOW_SLOT);
    expect(plan(result.split!.later).earliest).toEqual(CAKE_SLOT);
  });

  it("puts every line of the latest day in the later cart", () => {
    const result = plan([cake, otherCake, houska]);
    expect(result.split).toEqual({ sooner: [houska], later: [cake, otherCake] });
  });

  it("does not offer a split when the lines fall on the same day", () => {
    const result = plan([rohlik(), houska]);
    expect(result.split).toBeNull();
    expect(result.setBy).toBeNull(); // both are ready now: nobody sets the time
  });

  it("does not offer a split when the lines are on the same day at different times", () => {
    const result = plan([rohlik(100), houska]); // the rohlíky wait for the 14:30 run
    expect(result.earliest).toEqual({ date: "2026-12-01", time: "14:30" });
    expect(result.setBy).toBe(ROHLIK);
    expect(result.split).toBeNull();
  });

  it("names nobody for a single line", () => {
    expect(plan([rohlik()]).setBy).toBeNull();
    expect(plan([cake]).setBy).toBeNull();
  });

  it("names the first of the lines that tie for the latest earliest time", () => {
    expect(plan([houska, otherCake, cake]).setBy).toBe(OTHER_CAKE);
  });

  it("treats a line that cannot be reserved at all as the latest: no earliest, no pickup, no split", () => {
    const result = plan([rohlik(), { productId: 99, quantity: 1 }]);
    expect(result.earliest).toBeNull();
    expect(result.setBy).toBe(99);
    expect(result.pickup).toBeNull();
    expect(result.split).toBeNull();
    expect(result.lines.map((l) => [l.productId, l.ok])).toEqual([
      [ROHLIK, false],
      [99, false],
    ]);
  });

  it("uses the chosen pickup when it is bookable, and reports which lines do not work then", () => {
    const chosen = { date: "2026-12-01", time: "11:00" };
    const result = plan([rohlik(), cake], chosen);
    expect(result.pickup).toEqual(chosen);
    const [r, c] = result.lines;
    expect(r).toMatchObject({ ok: true, next: null });
    // Today's 08:00 cake run is past its Cutoff and has no Counter Stock.
    expect(c).toMatchObject({ ok: false, next: CAKE_SLOT });
    expect(c.run?.available).toBe(0);
  });

  it("falls back to the earliest time when the chosen pickup is in the past or outside the slots", () => {
    expect(plan([rohlik()], { date: "2026-12-01", time: "09:00" }).pickup).toEqual(NOW_SLOT);
    expect(plan([rohlik()], { date: "2026-12-02", time: "08:45" }).pickup).toEqual(NOW_SLOT);
    expect(plan([rohlik()], { date: "2027-01-01", time: "10:00" }).pickup).toEqual(NOW_SLOT);
  });

  it("shows what is left at the chosen time and offers the next run or another day", () => {
    const result = plan([rohlik(100)], { date: "2026-12-01", time: "11:00" });
    expect(result.lines[0]).toMatchObject({ ok: false, next: { date: "2026-12-01", time: "14:30" } });
    expect(result.lines[0].run?.available).toBe(60);
    // After the 14:30 Cutoff only 30 pieces are left in that run, so the offer is another day.
    const later = plan([rohlik(100)], { date: "2026-12-01", time: "16:00" }, "2026-12-01T13:00:00+01:00");
    expect(later.lines[0].run?.available).toBe(30);
    expect(later.lines[0].next).toEqual({ date: "2026-12-02", time: "09:00" });
  });
});
