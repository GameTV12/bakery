import { describe, expect, it } from "vitest";
import type { AvailabilityInput, ReservedItem, ScheduleEntry } from "@/lib/availability";
import type { Cart } from "@/lib/cart";
import { planDraft } from "./plan";

// Every case is a hand-written schedule and a draft, at Tuesday 2026-12-01 10:00 Prague time. The rules
// themselves are tested in src/lib/availability.test.ts; this is what Staff are told about a draft.

const ROLL = 1;
const BREAD = 2; // nobody bakes it
const CAKE = 3;
const NOW = "2026-12-01T10:00:00+01:00";
const DAILY = [1, 2, 3, 4, 5, 6, 7];

const schedule: ScheduleEntry[] = [
  { productId: ROLL, weekdays: DAILY, ovenTime: "06:00", cutoffHours: 12, counterStock: 120 },
  { productId: ROLL, weekdays: DAILY, ovenTime: "14:30", cutoffHours: 2, counterStock: 60 },
  // A made-to-order cake: no Counter Stock and a Cutoff 3 days ahead.
  { productId: CAKE, weekdays: DAILY, ovenTime: "08:00", cutoffHours: 72, counterStock: 0 },
];

function input(over: Partial<AvailabilityInput> = {}, now = NOW): AvailabilityInput {
  return {
    schedule,
    reserved: [],
    overrides: [],
    opensAt: "09:00",
    closesAt: "21:00",
    afterCutoffSharePercent: 50,
    now: new Date(now),
    ...over,
  };
}

const draft = (lines: [number, number][], pickup: Cart["pickup"] = null): Cart => ({
  lines: lines.map(([productId, quantity]) => ({ productId, quantity })),
  pickup,
});

const ANY = "V tento čas lze libovolné množství";

describe("planDraft: what Staff are told about a draft", () => {
  it("offers the first bookable time for a draft without lines, and every time from now on fits", () => {
    const plan = planDraft(input(), draft([]));

    expect(plan).toMatchObject({ pickup: { date: "2026-12-01", time: "10:00" }, earliest: null, setBy: null, lines: [] });
    expect(plan.fitting).toHaveLength(44);
    expect(plan.fitting[0]).toBe("10:00");
  });

  it("keeps the chosen pickup of a draft without lines", () => {
    const plan = planDraft(input(), draft([], { date: "2026-12-03", time: "15:30" }));

    expect(plan.pickup).toEqual({ date: "2026-12-03", time: "15:30" });
    expect(plan.earliest).toBeNull();
  });

  it("goes to the earliest time for everything when nothing is chosen", () => {
    // 3 rolls: the 06:00 run is past its Cutoff but has 60 pieces left, so today at 10:00 works.
    const plan = planDraft(input(), draft([[ROLL, 3]]));

    expect(plan.pickup).toEqual({ date: "2026-12-01", time: "10:00" });
    expect(plan.earliest).toBe("dnes v 10:00");
    expect(plan.setBy).toBeNull();
    expect(plan.lines).toEqual([{ productId: ROLL, ok: true, note: "V tento čas zbývá 60 ks" }]);
  });

  it("keeps a chosen pickup that works, and says that any quantity is possible before the Cutoff", () => {
    const plan = planDraft(input(), draft([[ROLL, 100]], { date: "2026-12-02", time: "12:00" }));

    expect(plan.pickup).toEqual({ date: "2026-12-02", time: "12:00" });
    // Everything could be ready earlier: 100 rolls need the 14:30 run today.
    expect(plan.earliest).toBe("dnes v 14:30");
    expect(plan.lines).toEqual([{ productId: ROLL, ok: true, note: ANY }]);
    expect(plan.fitting).toHaveLength(48);
  });

  it("says how many are left after the Cutoff, counting what is reserved already", () => {
    const reserved: ReservedItem[] = [
      { productId: ROLL, bakeDate: "2026-12-01", ovenTime: "06:00", quantity: 48, reservedAt: new Date("2026-12-01T08:00:00+01:00") },
    ];

    const plan = planDraft(input({ reserved }), draft([[ROLL, 5]], { date: "2026-12-01", time: "12:00" }));

    expect(plan.lines).toEqual([{ productId: ROLL, ok: true, note: "V tento čas zbývá 12 ks" }]);
  });

  it("explains a chosen pickup where a line does not fit, and says which times of that day do", () => {
    // 100 rolls at noon today: the 06:00 run has 60 left, the 14:30 run takes everything.
    const plan = planDraft(input(), draft([[ROLL, 100]], { date: "2026-12-01", time: "12:00" }));

    expect(plan.pickup).toEqual({ date: "2026-12-01", time: "12:00" });
    expect(plan.lines).toEqual([
      { productId: ROLL, ok: false, note: "V tento čas jen 60 ks, celé množství nejdříve dnes v 14:30" },
    ]);
    expect(plan.fitting).toHaveLength(26);
    expect(plan.fitting[0]).toBe("14:30");
    expect(plan.fitting.at(-1)).toBe("20:45");
  });

  it("says that nothing is left, with the next time", () => {
    const reserved: ReservedItem[] = [
      { productId: ROLL, bakeDate: "2026-12-01", ovenTime: "06:00", quantity: 60, reservedAt: new Date("2026-12-01T08:00:00+01:00") },
    ];

    const plan = planDraft(input({ reserved }), draft([[ROLL, 1]], { date: "2026-12-01", time: "12:00" }));

    expect(plan.lines).toEqual([{ productId: ROLL, ok: false, note: "V tento čas nelze, nejdříve dnes v 14:30" }]);
  });

  it("replaces a chosen pickup that has passed with the earliest time for everything", () => {
    const plan = planDraft(input(), draft([[ROLL, 100]], { date: "2026-12-01", time: "09:00" }));

    expect(plan.pickup).toEqual({ date: "2026-12-01", time: "14:30" });
    expect(plan.lines[0].ok).toBe(true);
  });

  it("goes to the day of a cake, and says which Product sets the time", () => {
    // The cake's Cutoff for Saturday 2026-12-05 is Wednesday 08:00, so it is the first day that works.
    const plan = planDraft(input(), draft([[ROLL, 3], [CAKE, 1]]));

    expect(plan.pickup).toEqual({ date: "2026-12-05", time: "09:00" });
    expect(plan.earliest).toBe("so 5. 12. v 9:00");
    expect(plan.setBy).toBe(CAKE);
    expect(plan.lines).toEqual([
      { productId: ROLL, ok: true, note: ANY },
      { productId: CAKE, ok: true, note: ANY },
    ]);
  });

  it("explains that a cake cannot be had yet on a day that is too soon", () => {
    const plan = planDraft(input(), draft([[CAKE, 1]], { date: "2026-12-03", time: "12:00" }));

    expect(plan.lines).toEqual([{ productId: CAKE, ok: false, note: "V tento čas nelze, nejdříve so 5. 12. v 9:00" }]);
    expect(plan.fitting).toEqual([]);
  });

  it("offers the first time and says so when a Product is not baked at all", () => {
    const plan = planDraft(input(), draft([[BREAD, 2]]));

    expect(plan.pickup).toEqual({ date: "2026-12-01", time: "10:00" });
    expect(plan.earliest).toBeNull();
    expect(plan.setBy).toBeNull();
    expect(plan.lines).toEqual([{ productId: BREAD, ok: false, note: "V tento čas nelze a v nejbližších 14 dnech už ne" }]);
    expect(plan.fitting).toEqual([]);
  });

  it("names no Product that sets the time when the lines can never be had together", () => {
    // The rolls are ready today, the bread is never baked: there is no time for both, so no Product "sets" one.
    const plan = planDraft(input(), draft([[ROLL, 3], [BREAD, 2]]));

    expect(plan.earliest).toBeNull();
    expect(plan.setBy).toBeNull();
    expect(plan.lines.map((line) => line.ok)).toEqual([true, false]);
  });

  it("has no pickup when the bakery has no bookable time at all", () => {
    const plan = planDraft(input({ opensAt: "09:00", closesAt: "09:00" }), draft([[ROLL, 1]]));

    expect(plan.pickup).toBeNull();
    expect(plan.fitting).toEqual([]);
    expect(plan.lines).toEqual([{ productId: ROLL, ok: false, note: "V tento čas nelze a v nejbližších 14 dnech už ne" }]);
  });
});

describe("planDraft: the options of the selects", () => {
  it("lists 14 days, today and tomorrow in words and the others with their weekday", () => {
    const { days } = planDraft(input(), draft([])).options;

    expect(days).toHaveLength(14);
    expect(days.slice(0, 4)).toEqual([
      { value: "2026-12-01", label: "dnes" },
      { value: "2026-12-02", label: "zítra" },
      { value: "2026-12-03", label: "čt 3. 12." },
      { value: "2026-12-04", label: "pá 4. 12." },
    ]);
    expect(days.at(-1)).toEqual({ value: "2026-12-14", label: "po 14. 12." });
  });

  it("lists the times of a whole day, without a leading zero", () => {
    const { times } = planDraft(input(), draft([])).options;

    expect(times).toHaveLength(48);
    expect(times.slice(0, 2)).toEqual([
      { value: "09:00", label: "9:00" },
      { value: "09:15", label: "9:15" },
    ]);
    expect(times.at(-1)).toEqual({ value: "20:45", label: "20:45" });
  });

  it("leaves today out of the days when it has no time left, so an empty list of times cannot be chosen", () => {
    // 20:50: the last slot of the day (20:45) has gone.
    const plan = planDraft(input({}, "2026-12-01T20:50:00+01:00"), draft([]));

    expect(plan.options.todayTimes).toEqual([]);
    expect(plan.options.days).toHaveLength(13);
    expect(plan.options.days.slice(0, 2)).toEqual([
      { value: "2026-12-02", label: "zítra" },
      { value: "2026-12-03", label: "čt 3. 12." },
    ]);
    expect(plan.options.days.at(-1)).toEqual({ value: "2026-12-14", label: "po 14. 12." });
    expect(plan.pickup).toEqual({ date: "2026-12-02", time: "09:00" });
  });

  it("starts today's times at the next slot from now", () => {
    expect(planDraft(input(), draft([])).options.todayTimes[0]).toEqual({ value: "10:00", label: "10:00" });
    // A few seconds into a slot, the slot is gone.
    const later = planDraft(input({}, "2026-12-01T10:00:30+01:00"), draft([]));
    expect(later.options.today).toBe("2026-12-01");
    expect(later.options.todayTimes[0]).toEqual({ value: "10:15", label: "10:15" });
    expect(later.options.todayTimes).toHaveLength(43);
  });
});
