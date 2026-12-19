import { describe, expect, it } from "vitest";
import { servingRun } from "../lib/availability";
import { DEMO_CATALOG, DEMO_RESERVATIONS, type DemoReservation } from "./demo-data";
import {
  FIRST_OFFSET,
  LAST_OFFSET,
  generateReservations,
  type GeneratedReservation,
} from "./demo-generated";

// Own calendar helpers, so that the tests do not share code with the generator.
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
function isoWeekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
}

const products = DEMO_CATALOG.flatMap((category) => category.products);
const bySlug = new Map(products.map((p) => [p.slug, p]));
const FROZEN = [{ dayOffset: 0, slug: "rohlik", ovenTime: "14:30" }];

const TODAYS = ["2026-12-01", "2027-03-27", "2027-07-15", "2026-10-25", "2028-02-29"];

function generate(today: string): GeneratedReservation[] {
  return generateReservations({ today, products, story: DEMO_RESERVATIONS, frozen: FROZEN });
}

/** The story and the generated Reservations of each day offset. */
function daysOf(today: string): Map<number, (DemoReservation | GeneratedReservation)[]> {
  const days = new Map<number, (DemoReservation | GeneratedReservation)[]>();
  for (let offset = FIRST_OFFSET; offset <= LAST_OFFSET; offset++) days.set(offset, []);
  for (const r of [...DEMO_RESERVATIONS, ...generate(today)]) days.get(r.dayOffset)!.push(r);
  return days;
}

describe("the generated demo Reservations", () => {
  it("fill every day from 7 days back to 13 days ahead with 6 to 12 Reservations in at least 4 different hours", () => {
    for (const today of TODAYS) {
      for (const [offset, rows] of daysOf(today)) {
        const label = `${today} ${offset}`;
        expect(rows.length, label).toBeGreaterThanOrEqual(6);
        expect(rows.length, label).toBeLessThanOrEqual(12);
        expect(new Set(rows.map((r) => r.pickupTime.slice(0, 2))).size, label).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it("give the same Reservations for the same day, and the same ones for a date whatever day it is today", () => {
    expect(generate("2026-12-01")).toEqual(generate("2026-12-01"));
    // 2026-12-11 is 10 days ahead on the 1st and 9 days ahead on the 2nd: past the story in both, so only its date decides.
    const ofDate = (today: string, date: string) =>
      generate(today)
        .filter((r) => addDays(today, r.dayOffset) === date)
        .map((r) => ({ ...r, dayOffset: 0 }));
    const first = ofDate("2026-12-01", "2026-12-11");
    expect(first.length).toBeGreaterThanOrEqual(6);
    expect(ofDate("2026-12-02", "2026-12-11")).toEqual(first);
  });

  it("use names from the fixed list and phone numbers from +420 700 000 131 up, none of them twice", () => {
    for (const today of TODAYS) {
      const rows = generate(today);
      const phones = rows.map((r) => r.phone);
      expect(new Set(phones).size).toBe(phones.length);
      for (const phone of phones) {
        expect(phone).toMatch(/^\+420700000\d{3}$/);
        expect(Number(phone.slice(-3))).toBeGreaterThanOrEqual(131);
      }
      for (const { name } of rows) expect(name.trim().split(/\s+/).length).toBeGreaterThanOrEqual(2);
      const storyPhones = new Set(DEMO_RESERVATIONS.map((r) => r.phone));
      for (const phone of phones) expect(storyPhones.has(phone)).toBe(false);
    }
  });

  it("have the statuses of the day: past days picked up, Cancelled and No-show; future days confirmed, pending and Cancelled", () => {
    for (const today of TODAYS) {
      for (const [offset, rows] of daysOf(today)) {
        const statuses = new Set(rows.map((r) => r.status));
        const label = `${today} ${offset}`;
        if (offset < 0) for (const s of ["picked_up", "cancelled", "confirmed"] as const) expect(statuses.has(s), `${label} ${s}`).toBe(true);
        if (offset > 0) for (const s of ["confirmed", "pending", "cancelled"] as const) expect(statuses.has(s), `${label} ${s}`).toBe(true);
        if (offset < 0) expect(statuses.has("pending"), label).toBe(false);
        expect(statuses.has("served") && offset !== 0, label).toBe(false);
      }
    }
  });

  it("make each pending Reservation over the Guest limit, on the web, and not paid", () => {
    for (const today of TODAYS) {
      for (const r of generate(today).filter((g) => g.status === "pending")) {
        const total = r.items.reduce((sum, [slug, quantity]) => sum + quantity * bySlug.get(slug)!.priceMinor, 0);
        expect(total > 50_000 || r.items.some(([, quantity]) => quantity > 10), JSON.stringify(r)).toBe(true);
        expect(r.channel).toBe("web");
        expect(r.payment).toBeUndefined();
      }
    }
  });

  it("keep a web Reservation that is not pending inside the Guest limit", () => {
    for (const today of TODAYS) {
      for (const r of generate(today).filter((g) => g.channel === "web" && g.status !== "pending")) {
        const total = r.items.reduce((sum, [slug, quantity]) => sum + quantity * bySlug.get(slug)!.priceMinor, 0);
        expect(total, JSON.stringify(r)).toBeLessThanOrEqual(50_000);
        for (const [, quantity] of r.items) expect(quantity).toBeLessThanOrEqual(10);
      }
    }
  });

  it("take every item from a Product that a Bake Run bakes that day, at or before the pickup time", () => {
    for (const today of TODAYS) {
      for (const r of generate(today)) {
        const date = addDays(today, r.dayOffset);
        expect(r.items.length).toBeGreaterThanOrEqual(1);
        expect(r.items.length).toBeLessThanOrEqual(4);
        expect(new Set(r.items.map(([slug]) => slug)).size).toBe(r.items.length);
        for (const [slug, quantity] of r.items) {
          expect(quantity).toBeGreaterThan(0);
          const product = bySlug.get(slug)!;
          expect(servingRun(product.runs, date, r.pickupTime), `${date} ${r.pickupTime} ${slug}`).toBeDefined();
          expect(product.runs.some((run) => run.weekdays.includes(isoWeekday(date)))).toBe(true);
        }
      }
    }
  });

  it("fit every Bake Run that is not a cake's, after the story, and leave today's 14:30 Rohlík run alone", () => {
    for (const today of TODAYS) {
      const held = new Map<string, number>();
      const rows = [...DEMO_RESERVATIONS, ...generate(today)].filter((r) => r.status !== "cancelled");
      for (const r of rows) {
        const date = addDays(today, r.dayOffset);
        for (const [slug, quantity] of r.items) {
          const product = bySlug.get(slug)!;
          const run = servingRun(product.runs, date, r.pickupTime)!;
          const key = `${date}|${slug}|${run.ovenTime}`;
          held.set(key, (held.get(key) ?? 0) + quantity);
          if (!product.madeToOrder) expect(held.get(key)!, key).toBeLessThanOrEqual(run.counterStock);
        }
      }
      expect(held.get(`${today}|rohlik|14:30`)).toBe(8);

      const generated = generate(today).flatMap((r) => r.items.map(([slug]) => ({ r, slug })));
      for (const { r, slug } of generated) {
        const date = addDays(today, r.dayOffset);
        const run = servingRun(bySlug.get(slug)!.runs, date, r.pickupTime)!;
        expect(date === today && slug === "rohlik" && run.ovenTime === "14:30", `${date} ${slug}`).toBe(false);
      }
    }
  });

  it("have a cake that is not Cancelled in every three days in a row, with a note, and none of them by Guest outside the pending ones", () => {
    for (const today of TODAYS) {
      const days = daysOf(today);
      const isCake = (r: DemoReservation) => r.items.some(([slug]) => bySlug.get(slug)!.madeToOrder);
      for (let offset = FIRST_OFFSET; offset + 2 <= LAST_OFFSET; offset++) {
        const rows = [offset, offset + 1, offset + 2].flatMap((o) => days.get(o)!);
        expect(rows.some((r) => isCake(r) && r.status !== "cancelled"), `${today} from ${offset}`).toBe(true);
      }
      for (const r of generate(today).filter(isCake)) {
        expect(r.note, JSON.stringify(r)).toBeTruthy();
        expect(r.items).toHaveLength(1);
        expect(r.items[0][1]).toBe(1);
        expect(r.channel === "web" ? r.status === "pending" : true).toBe(true);
      }
    }
  });

  it("pay some by bank transfer, refund one or two Cancelled ones, and pay no pending or No-show Reservation", () => {
    for (const today of TODAYS) {
      const rows = generate(today);
      const paid = rows.filter((r) => r.payment === "paid");
      const refunded = rows.filter((r) => r.payment === "refunded");
      expect(paid.length).toBeGreaterThanOrEqual(5);
      expect(refunded.length).toBeGreaterThanOrEqual(1);
      expect(refunded.length).toBeLessThanOrEqual(2);
      for (const r of refunded) {
        expect(r.status).toBe("cancelled");
        expect(r.channel).toBe("web");
      }
      for (const r of paid) {
        expect(r.channel).toBe("web");
        expect(["picked_up", "confirmed", "served"]).toContain(r.status);
        expect(r.dayOffset < 0 && r.status === "confirmed").toBe(false);
      }
    }
  });

  it("stay within the window of days and in opening hours at 15-minute steps", () => {
    for (const today of TODAYS) {
      for (const r of generate(today)) {
        expect(r.dayOffset).toBeGreaterThanOrEqual(FIRST_OFFSET);
        expect(r.dayOffset).toBeLessThanOrEqual(LAST_OFFSET);
        expect(r.pickupTime).toMatch(/^(09|1\d|20):(00|15|30|45)$/);
        expect(["web", "phone"]).toContain(r.channel);
      }
    }
  });

  it("put a pending Reservation of today in the evening, so that it is not already overdue", () => {
    for (const today of TODAYS) {
      for (const r of generate(today).filter((g) => g.dayOffset === 0 && g.status === "pending")) {
        expect(r.pickupTime >= "17:00").toBe(true);
      }
    }
  });
});
