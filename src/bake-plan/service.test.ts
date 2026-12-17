import { eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { bakePlanVisits, bakeRunOverrides, reservations, standardSchedule, user } from "@/db/schema";
import { now, resetClock, setNow } from "@/lib/clock";
import cs from "../../messages/cs.json";
import { type Catalog, insertCatalog, insertReservation, type NewRow } from "../../tests/support/reservation-rows";
import { bakePlan, bakePlans } from "./service";
import { lastPlanVisit, recordPlanVisit } from "./visits";

const db = getDb();
const DAY = "2026-12-01"; // Tuesday, ISO weekday 2. Prague is UTC+1.
const TUESDAY = 2;

let catalog: Catalog;
let rohlik: number; // 4,50 Kč, "Roll" in English
let kolac: number;

beforeAll(async () => {
  catalog = await insertCatalog(db);
  ({ rohlik, kolac } = catalog);
  for (const id of ["baker-a", "baker-b"]) {
    await db.insert(user).values({ id, name: id, email: `${id}@bakery8.test`, role: "owner" });
  }
});

beforeEach(async () => {
  await db.delete(reservations);
  await db.delete(standardSchedule);
  await db.delete(bakeRunOverrides);
  await db.delete(bakePlanVisits);
  setNow(`${DAY}T10:00:00+01:00`);
});

afterEach(() => resetClock());

/** A Standard Schedule row for Tuesdays (or the given weekdays). Cutoff: 2 hours before the oven. */
const schedule = (productId: number, ovenTime: string, counterStock: number, weekdays = [TUESDAY], cutoffHours = 2) =>
  db.insert(standardSchedule).values({ productId, weekdays, ovenTime, cutoffHours, counterStock });

/** A Reservation row of our own; `at` is a Prague time on DAY, e.g. "09:00". */
const reserve = (row: NewRow & { at?: string; cancelledAtTime?: string }) => {
  const { at = "08:00", cancelledAtTime, ...rest } = row;
  return insertReservation(db, catalog, {
    createdAt: new Date(`${DAY}T${at}:00+01:00`),
    ...rest,
    ...(cancelledAtTime ? { cancelledAt: new Date(`${DAY}T${cancelledAtTime}:00+01:00`) } : {}),
  });
};

const run = async (ovenTime: string, productId = rohlik, day = DAY) => {
  const plan = await bakePlan(db, day);
  return plan.runs.find((r) => r.productId === productId && r.ovenTime === ovenTime);
};

describe("a run's numbers", () => {
  it("shows ADR 0001's example: Counter Stock 60 + 8 reserved = 68, Cutoff 12:30", async () => {
    await schedule(rohlik, "14:30", 60);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 3, 450]], pickupTime: "15:30", at: "09:00" });
    await reserve({ ovenTime: "14:30", items: [[rohlik, 5, 450]], pickupTime: "15:45", at: "09:10" });

    const plan = await bakePlan(db, DAY);

    expect(plan.date).toBe(DAY);
    expect(plan.runs).toEqual([
      expect.objectContaining({
        productId: rohlik,
        name: "Rohlík",
        ovenTime: "14:30",
        total: 68,
        counter: 60,
        reserved: 8,
        locked: false,
        cutoffAt: new Date(`${DAY}T12:30:00+01:00`),
      }),
    ]);
  });

  it("names the Products in the asked language", async () => {
    await schedule(rohlik, "14:30", 60);
    expect((await bakePlan(db, DAY, { locale: "en" })).runs[0].name).toBe("Roll");
  });

  it("sorts the runs by oven time and keeps menu order for equal times", async () => {
    await schedule(kolac, "14:30", 5);
    await schedule(kolac, "07:00", 5);
    await schedule(rohlik, "07:00", 5);
    await schedule(rohlik, "06:00", 5);

    const plan = await bakePlan(db, DAY);

    expect(plan.runs.map((r) => [r.ovenTime, r.name])).toEqual([
      ["06:00", "Rohlík"],
      ["07:00", "Rohlík"],
      ["07:00", "Koláč"],
      ["14:30", "Koláč"],
    ]);
  });

  it("leaves out other weekdays' runs and runs with nothing to bake", async () => {
    await schedule(rohlik, "06:00", 10);
    await schedule(rohlik, "07:00", 10, [3]); // Wednesday
    await schedule(kolac, "08:00", 0); // a cake nobody reserved

    expect((await bakePlan(db, DAY)).runs.map((r) => r.ovenTime)).toEqual(["06:00"]);
  });

  it("shows a run that has no Counter Stock but is reserved", async () => {
    await schedule(kolac, "08:00", 0, [TUESDAY], 48);
    // Cutoff 48 h before 08:00 is 2026-11-29 08:00: reserved a week ahead, before it.
    await reserve({ ovenTime: "08:00", items: [[kolac, 1, 2500]], pickupTime: "15:00", createdAt: new Date("2026-11-24T08:00:00+01:00") });

    expect(await run("08:00", kolac)).toMatchObject({ total: 1, counter: 0, reserved: 1 });
  });

  it("takes the last schedule row when two give the same Product and oven time on the day", async () => {
    await schedule(rohlik, "06:00", 10);
    await schedule(rohlik, "06:00", 30);
    const plan = await bakePlan(db, DAY);
    expect(plan.runs).toHaveLength(1);
    expect(plan.runs[0].counter).toBe(30);
  });

  it("ignores Reservations of other days and other runs", async () => {
    await schedule(rohlik, "06:00", 10);
    await schedule(rohlik, "14:30", 10);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 4, 450]], pickupDate: "2026-12-02" });
    await reserve({ ovenTime: "14:30", items: [[kolac, 4, 2500]] });

    expect(await run("06:00")).toMatchObject({ total: 10, reserved: 0 });
    expect(await run("14:30")).toMatchObject({ total: 10, reserved: 0 });
  });

  it("still has its items for a day in the past", async () => {
    await schedule(rohlik, "14:30", 60);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 8, 450]], status: "picked_up" });
    setNow("2026-12-05T10:00:00+01:00");

    expect(await run("14:30")).toMatchObject({ total: 68, counter: 60, reserved: 8, locked: true });
  });
});

describe("the plans of several days", () => {
  const DAYS = ["2026-12-01", "2026-12-02", "2026-12-03"];

  it("gives the same plans as asking day by day, in the order of the dates", async () => {
    await schedule(rohlik, "06:00", 100, [2, 3, 4]);
    await schedule(kolac, "14:30", 20, [2, 4]);
    await reserve({ ovenTime: "06:00", items: [[rohlik, 8, 450]], at: "09:00" });
    await reserve({ ovenTime: "14:30", items: [[kolac, 3, 2500]], at: "09:00", cancelledAtTime: "09:30", status: "cancelled" });
    await reserve({ ovenTime: "06:00", items: [[rohlik, 5, 450]], at: "09:00", pickupDate: "2026-12-03" });
    await db.insert(bakeRunOverrides).values({ productId: rohlik, bakeDate: "2026-12-02", ovenTime: "06:00", counterStock: 7, cutoffHours: null });

    const together = await bakePlans(db, DAYS);

    expect(together.map((p) => p.date)).toEqual(DAYS);
    expect(together).toEqual(await Promise.all(DAYS.map((d) => bakePlan(db, d))));
    expect(together[1].runs[0]).toMatchObject({ total: 7, counter: 7 });
    expect(together[2].runs[0]).toMatchObject({ total: 105, reserved: 5 });
  });

  it("asks the database as often for 13 days as for 1", async () => {
    await schedule(rohlik, "06:00", 100, [1, 2, 3, 4, 5, 6, 7]);
    const spy = vi.spyOn(db, "select");
    await bakePlans(db, [DAY]);
    const one = spy.mock.calls.length;
    spy.mockClear();

    await bakePlans(db, Array.from({ length: 13 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`));

    expect(spy.mock.calls.length).toBe(one);
    spy.mockRestore();
  });

  it("is empty for no dates", async () => {
    expect(await bakePlans(db, [])).toEqual([]);
  });
});

describe("a day's own numbers", () => {
  const ownNumbers = (ovenTime: string, counterStock: number, cutoffHours: number | null = null, bakeDate = DAY) =>
    db.insert(bakeRunOverrides).values({ productId: rohlik, bakeDate, ovenTime, counterStock, cutoffHours });

  it("changes that day's counter and total, and no other day's", async () => {
    await schedule(rohlik, "14:30", 60);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 8, 450]], at: "09:00" });
    await ownNumbers("14:30", 40);

    expect(await run("14:30")).toMatchObject({ total: 48, counter: 40, reserved: 8 });
    expect(await run("14:30", rohlik, "2026-12-08")).toMatchObject({ total: 60, counter: 60, reserved: 0 });
  });

  it("leaves another oven time of the Product alone", async () => {
    await schedule(rohlik, "06:00", 100);
    await schedule(rohlik, "14:30", 60);
    await ownNumbers("14:30", 40);

    expect(await run("06:00")).toMatchObject({ total: 100 });
  });

  it("leaves out a run set to 0 when nothing is reserved", async () => {
    await schedule(rohlik, "14:30", 60);
    await ownNumbers("14:30", 0);

    expect((await bakePlan(db, DAY)).runs).toEqual([]);
  });

  it("decides the lock by the day's own Cutoff: with 1 hour it is 13:30, so 13:00 is still before it", async () => {
    await schedule(rohlik, "14:30", 60); // Cutoff 2 h: 12:30
    await ownNumbers("14:30", 100, 1);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 8, 450]], at: "12:45" });
    setNow(`${DAY}T13:00:00+01:00`);

    expect(await run("14:30")).toMatchObject({
      locked: false,
      total: 108, // 12:45 is before the day's own Cutoff
      cutoffAt: new Date(`${DAY}T13:30:00+01:00`),
    });
  });
});

describe("cancelled and No-show Reservations", () => {
  // The ticket's fixture: one picked up (5), one cancelled (3), one No-show (4) on one run of Counter Stock 60.
  const fixture = async (cancelledAtTime: string) => {
    await schedule(rohlik, "14:30", 60);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 5, 450]], status: "picked_up", at: "09:00" });
    await reserve({ ovenTime: "14:30", items: [[rohlik, 3, 450]], status: "cancelled", at: "09:10", cancelledAtTime });
    // Confirmed and nobody came: a No-show once the clock is at or after 21:00 that day.
    await reserve({ ovenTime: "14:30", items: [[rohlik, 4, 450]], status: "confirmed", at: "09:20", pickupTime: "16:00" });
    setNow(`${DAY}T21:00:00+01:00`);
  };

  it("takes the pieces of a Reservation cancelled before the Cutoff back into Counter Stock", async () => {
    await fixture("11:00");
    expect(await run("14:30")).toMatchObject({ total: 69, reserved: 9, counter: 60 });
  });

  it("does not shrink the run for a Reservation cancelled after the Cutoff: its pieces go to the counter", async () => {
    await fixture("13:00");
    expect(await run("14:30")).toMatchObject({ total: 72, reserved: 9, counter: 63 });
  });

  it("treats a cancellation at the Cutoff minute as after it", async () => {
    await fixture("12:30");
    expect(await run("14:30")).toMatchObject({ total: 72, reserved: 9, counter: 63 });
  });

  it("still counts a No-show as reserved", async () => {
    await schedule(rohlik, "14:30", 60);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 4, 450]], status: "confirmed", pickupTime: "16:00" });
    setNow("2026-12-02T10:00:00+01:00");
    expect(await run("14:30")).toMatchObject({ total: 64, reserved: 4, counter: 60 });
  });

  it("matches the worked example of the numbers: 3 cancelled at 13:00 or 11:00", async () => {
    await schedule(rohlik, "14:30", 60);
    const three = await reserve({ ovenTime: "14:30", items: [[rohlik, 3, 450]], at: "09:00" });
    await reserve({ ovenTime: "14:30", items: [[rohlik, 5, 450]], at: "09:10" });
    const cancel = (time: string) =>
      db.update(reservations).set({ status: "cancelled", cancelledAt: new Date(`${DAY}T${time}:00+01:00`) });

    await cancel("13:00").where(eq(reservations.id, three));
    expect(await run("14:30")).toMatchObject({ total: 68, reserved: 5, counter: 63 });
    await cancel("11:00").where(eq(reservations.id, three));
    expect(await run("14:30")).toMatchObject({ total: 65, reserved: 5, counter: 60 });
  });

  it("counts a cancelled Reservation without a cancelled_at as cancelled when it was made", async () => {
    await schedule(rohlik, "14:30", 60);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 3, 450]], status: "cancelled", at: "09:00" });
    expect(await run("14:30")).toMatchObject({ total: 60, reserved: 0, counter: 60 });
  });
});

describe("a Reservation made after the Cutoff", () => {
  it("takes from the counter: the total stays, reserved goes up, the counter goes down", async () => {
    await schedule(rohlik, "14:30", 60);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 3, 450]], at: "09:00" });
    await reserve({ ovenTime: "14:30", items: [[rohlik, 5, 450]], at: "09:10" });
    expect(await run("14:30")).toMatchObject({ total: 68, reserved: 8, counter: 60 });

    await reserve({ ovenTime: "14:30", items: [[rohlik, 5, 450]], at: "13:00" });
    expect(await run("14:30")).toMatchObject({ total: 68, reserved: 13, counter: 55 });
  });

  it("never shows a negative counter: the total grows to the reserved pieces", async () => {
    // The schedule was edited after the Reservations were made: Counter Stock 60 became 2.
    await schedule(rohlik, "14:30", 2);
    await reserve({ ovenTime: "14:30", items: [[rohlik, 5, 450]], at: "13:00" });
    expect(await run("14:30")).toMatchObject({ total: 5, reserved: 5, counter: 0 });
  });
});

describe("the lock", () => {
  beforeEach(() => schedule(rohlik, "14:30", 60)); // Cutoff 12:30

  it.each([
    ["one minute before the Cutoff", "12:29", false],
    ["at the Cutoff minute", "12:30", true],
    ["after the Cutoff", "13:45", true],
  ])("%s", async (_name, time, locked) => {
    setNow(`${DAY}T${time}:00+01:00`);
    expect((await run("14:30"))?.locked).toBe(locked);
  });
});

describe("what changed since a Staff member's last visit", () => {
  beforeEach(() => schedule(rohlik, "14:30", 60));

  const at = (time: string) => setNow(`${DAY}T${time}:00+01:00`);
  /** What the plan page does: stamp the instant, read the last visit, read the plan, then record the visit. */
  const visit = async (staffId: string, day = DAY) => {
    const seenAt = now();
    const since = await lastPlanVisit(db, staffId, day);
    const plan = await bakePlan(db, day, { since });
    await recordPlanVisit(db, staffId, day, seenAt);
    return plan;
  };

  it("tracks visits per Staff member: A's visit does not touch B's", async () => {
    at("10:00");
    expect((await visit("baker-a")).changes).toBeNull(); // the first visit shows no changes
    expect((await visit("baker-b")).changes).toBeNull();

    await reserve({ ovenTime: "14:30", items: [[rohlik, 3, 450]], at: "11:00" });
    await reserve({ ovenTime: "14:30", items: [[rohlik, 2, 450]], at: "11:10" });

    at("14:05");
    const a = await visit("baker-a");
    expect(a.changes).toEqual({
      since: new Date(`${DAY}T10:00:00+01:00`),
      newReservations: 2,
      cancelledReservations: 0,
    });
    expect(a.runs[0].newPieces).toBe(5);

    at("14:10");
    const b = await visit("baker-b");
    expect(b.changes).toMatchObject({ since: new Date(`${DAY}T10:00:00+01:00`), newReservations: 2 });
    expect(b.runs[0].newPieces).toBe(5);

    at("14:20");
    const again = await visit("baker-a");
    expect(again.changes).toEqual({
      since: new Date(`${DAY}T14:05:00+01:00`),
      newReservations: 0,
      cancelledReservations: 0,
    });
    expect(again.runs[0].newPieces).toBe(0);
  });

  it("tracks each plan day on its own", async () => {
    at("10:00");
    await visit("baker-a");
    await schedule(rohlik, "14:30", 60, [3]);
    expect((await visit("baker-a", "2026-12-02")).changes).toBeNull();
    expect((await visit("baker-a", "2026-12-02")).changes).not.toBeNull();
  });

  it("counts a Reservation the Staff member had already seen as cancelled when it is cancelled", async () => {
    const seen = await reserve({ ovenTime: "14:30", items: [[rohlik, 3, 450]], at: "09:00" });
    at("10:00");
    await visit("baker-a");

    // One made and cancelled between the visits was never seen: it counts as neither.
    await reserve({ ovenTime: "14:30", items: [[rohlik, 4, 450]], at: "10:30", status: "cancelled", cancelledAtTime: "10:40" });
    await db
      .update(reservations)
      .set({ status: "cancelled", cancelledAt: new Date(`${DAY}T11:00:00+01:00`) })
      .where(eq(reservations.id, seen));

    at("11:30");
    expect((await visit("baker-a")).changes).toEqual({
      since: new Date(`${DAY}T10:00:00+01:00`),
      newReservations: 0,
      cancelledReservations: 1,
    });
  });

  it("does not record anything when the plan is only read (the print view)", async () => {
    at("10:00");
    await bakePlan(db, DAY);
    expect((await visit("baker-a")).changes).toBeNull();
  });
});

describe("the recorded visits", () => {
  const instant = (time: string) => new Date(`${DAY}T${time}:00+01:00`);

  it("are empty before a visit and give the recorded instant after it", async () => {
    expect(await lastPlanVisit(db, "baker-a", DAY)).toBeNull();
    await recordPlanVisit(db, "baker-a", DAY, instant("10:00"));
    expect(await lastPlanVisit(db, "baker-a", DAY)).toEqual(instant("10:00"));
    expect(await lastPlanVisit(db, "baker-b", DAY)).toBeNull();
    expect(await lastPlanVisit(db, "baker-a", "2026-12-02")).toBeNull();
  });

  it("never move backwards: an older stamp (a slow tab) does not erase a newer visit", async () => {
    await recordPlanVisit(db, "baker-a", DAY, instant("12:00"));
    await recordPlanVisit(db, "baker-a", DAY, instant("11:00"));
    expect(await lastPlanVisit(db, "baker-a", DAY)).toEqual(instant("12:00"));
    await recordPlanVisit(db, "baker-a", DAY, instant("13:00"));
    expect(await lastPlanVisit(db, "baker-a", DAY)).toEqual(instant("13:00"));
  });

  it("can be recorded twice with the same instant (React strict mode runs an effect twice)", async () => {
    await recordPlanVisit(db, "baker-a", DAY, instant("12:00"));
    await recordPlanVisit(db, "baker-a", DAY, instant("12:00"));
    expect(await lastPlanVisit(db, "baker-a", DAY)).toEqual(instant("12:00"));
  });
});

describe("the texts", () => {
  const t = createTranslator({ locale: "cs", messages: cs, namespace: "BakePlan" });

  it("writes a run as the ADR does", () => {
    expect(t("run", { name: "Rohlík", time: "14:30", total: 68, counter: 60, reserved: 8 })).toBe(
      "Rohlík 14:30 — 68 (60 + 8 rezervací)",
    );
    expect(t("run", { name: "Rohlík", time: "6:00", total: 61, counter: 60, reserved: 1 })).toBe("Rohlík 6:00 — 61 (60 + 1 rezervace)");
    expect(t("run", { name: "Rohlík", time: "6:00", total: 63, counter: 60, reserved: 3 })).toBe("Rohlík 6:00 — 63 (60 + 3 rezervace)");
  });

  it("writes the banner with Czech plurals", () => {
    expect(t("changes", { count: 2, since: "14:05" })).toBe("+2 nové rezervace od 14:05");
    expect(t("changes", { count: 1, since: "14:05" })).toBe("+1 nová rezervace od 14:05");
    expect(t("changes", { count: 5, since: "14:05" })).toBe("+5 nových rezervací od 14:05");
  });
});
