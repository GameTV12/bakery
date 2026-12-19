/**
 * The generated part of the demo's Reservations: three weeks of them, so that every day from 7 days back to 13 days
 * ahead has 6 to 12, at different hours. The hand-written story (`DEMO_RESERVATIONS`) stays as it is and counts towards
 * each day's number. Pure and deterministic: the Reservations of a date come from a small PRNG keyed by that date, the
 * story and the catalog, with no clock and no database. src/db/seed.ts writes them.
 *
 * They follow the story's rules: only what a Bake Run bakes that day, from the run at or before the pickup time; no run
 * holds more pieces than its Counter Stock (a made-to-order cake has none, so it is not limited); statuses by day; web
 * and phone; a cake with a note every three days; a pending Reservation is over the Guest limit.
 */

import { servingRun } from "../lib/availability";
import { addDays } from "../lib/clock";
import type { DemoProduct, DemoReservation } from "./demo-data";

/** The days that are filled, relative to today. */
export const FIRST_OFFSET = -7;
export const LAST_OFFSET = 13;

const MIN_PER_DAY = 6;
const MAX_PER_DAY = 12;

/** What a Reservation did not get from the story: how it was paid. "refunded" is a paid, then Cancelled one given back. */
export type GeneratedReservation = DemoReservation & { payment?: "paid" | "refunded" };

export type GenerateInput = {
  /** Today in Prague, YYYY-MM-DD. */
  today: string;
  products: DemoProduct[];
  /** The hand-written Reservations, of any days: the generator reads those of each day it fills. */
  story: DemoReservation[];
  /** Bake Runs that no generated Reservation may take from, on that day: ADR 0001's example is one. */
  frozen: { dayOffset: number; slug: string; ovenTime: string }[];
};

type Status = DemoReservation["status"];
type Slot = { status: Status; cake: boolean; refund: boolean };

const DAY_MS = 86_400_000;
/** 09:00 ... 20:45 are the pickup times, so these are the hours. */
const HOURS = Array.from({ length: 12 }, (_, i) => String(9 + i).padStart(2, "0"));
const MINUTES = ["00", "15", "30", "45"];
/** A Guest may reserve this much, and this many pieces of one Product, without Staff (the demo's settings). */
const GUEST_TOTAL_MINOR = 50_000;
const GUEST_PIECES = 10;
const PHONE_TOTAL_MINOR = 100_000;

const NAMES = [
  // Czech
  "Anna Pokorná", "Václav Urban", "Lenka Dostálová", "Michal Sedláček", "Tereza Vávrová", "Filip Zeman", "Markéta Jelínková",
  "David Kratochvíl", "Veronika Šimková", "Lukáš Pospíšil", "Adéla Kučerová", "Jan Blažek", "Petra Navrátilová", "Roman Čermák",
  "Klára Holubová", "Štěpán Mach", "Monika Bartošová", "Vojtěch Hruška", "Gabriela Kolářová", "Aleš Doležal",
  // Slovak
  "Zuzana Kováčová", "Peter Horváth", "Mária Baláž", "Juraj Kopecký", "Katarína Lukáčová", "Marek Tóth", "Lucia Hudáková",
  "Branislav Šimko", "Jana Šebová", "Ján Pavlík",
  // Vietnamese
  "Nguyen Thi Mai", "Tran Van Nam", "Le Hoang Anh", "Pham Minh Duc", "Vu Thi Hoa", "Dang Quoc Bao", "Hoang Thu Trang",
  "Bui Van Long", "Do Thanh Huyen", "Ngo Duc Thang",
  // Ukrainian
  "Natalia Tkachenko", "Andriy Melnychuk", "Svitlana Boyko", "Oleksandr Kravchuk", "Halyna Moroz", "Taras Lysenko",
  "Kateryna Polishchuk", "Vasyl Savchuk", "Yulia Zaharchenko", "Bohdan Rudenko",
  // Russian
  "Elena Smirnova", "Sergey Ivanov", "Olga Kuznetsova", "Dmitry Popov", "Tatiana Vasilieva", "Alexey Sokolov", "Irina Mikhailova",
  "Nikolai Fedorov", "Marina Orlova", "Pavel Volkov",
];

const NOTES = [
  "nakrájet",
  "bez sáčku, vezmu si vlastní",
  "Vyzvedne moje maminka.",
  "Prosím dobře propečené.",
  "Přijdu o něco později.",
  "Prosím zabalit zvlášť.",
  "Vyzvedne soused, bude vědět jméno.",
  "Do krabice, ať se to nepomačká.",
];

const CAKE_NOTES = [
  "Na dortu nápis: Všechno nejlepší, Marto!",
  "Dort je k narozeninám, svíčky si přineseme.",
  "Bez ořechů, alergie.",
  "Dort na firemní oslavu, prosím bez nápisu.",
  "Na dortu nápis: Gratulujeme k promoci!",
  "Dort pro dítě, prosím bez alkoholu.",
  "Vyzvednu ho k večeři, ať je v chladu.",
];

/** A small seeded PRNG (mulberry32): a number in [0, 1) at each call. */
function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Whole days since 1970-01-01 of a Prague calendar date. */
function dayNumber(date: string): number {
  return Math.round(Date.parse(`${date}T12:00:00Z`) / DAY_MS);
}

type Rng = ReturnType<typeof makeRng>;

function makeRng(date: string) {
  const next = prng(Math.imul(dayNumber(date) + 1, 2654435761));
  const int = (n: number) => Math.floor(next() * n);
  return {
    next,
    int,
    chance: (p: number) => next() < p,
    pick: <T>(items: readonly T[]): T => items[int(items.length)],
    shuffle: <T>(items: readonly T[]): T[] => {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

/** The status of a generated Reservation that no rule forces. */
function randomStatus(rng: Rng, offset: number): Status {
  const roll = rng.int(100);
  if (offset < 0) return roll < 70 ? "picked_up" : roll < 85 ? "cancelled" : "confirmed";
  if (offset === 0) return roll < 78 ? "served" : roll < 90 ? "cancelled" : "pending";
  return roll < 70 ? "confirmed" : roll < 85 ? "pending" : "cancelled";
}

/** The Reservations that the generator adds to one day. */
function generateDay(input: GenerateInput, offset: number): GeneratedReservation[] {
  const date = addDays(input.today, offset);
  const rng = makeRng(date);
  const story = input.story.filter((r) => r.dayOffset === offset);
  const bySlug = new Map(input.products.map((p) => [p.slug, p]));
  const bakedAhead = input.products.filter((p) => !p.madeToOrder);
  const cakes = input.products.filter((p) => p.madeToOrder);
  const number = dayNumber(date);

  // The pieces of each run that are already taken: by the story, and then by what this day adds.
  const held = new Map<string, number>();
  const runKey = (slug: string, ovenTime: string) => `${slug}|${ovenTime}`;
  for (const r of story.filter((s) => s.status !== "cancelled")) {
    for (const [slug, quantity] of r.items) {
      const run = servingRun(bySlug.get(slug)!.runs, date, r.pickupTime);
      if (run) held.set(runKey(slug, run.ovenTime), (held.get(runKey(slug, run.ovenTime)) ?? 0) + quantity);
    }
  }
  const frozen = new Set(input.frozen.filter((f) => f.dayOffset === offset).map((f) => runKey(f.slug, f.ovenTime)));

  // The target is fixed by the date; the story counts towards it.
  const target = MIN_PER_DAY + rng.int(MAX_PER_DAY - MIN_PER_DAY + 1);

  // The slots: first what the day must have, then random ones up to the target.
  const required: Status[] = offset < 0 ? ["picked_up", "cancelled", "confirmed"] : offset > 0 ? ["confirmed", "pending", "cancelled"] : [];
  const have = new Set(story.map((r) => r.status));
  const slots: Slot[] = required.filter((s) => !have.has(s)).map((status) => ({ status, cake: false, refund: false }));

  // One or two days in the window refund a Cancelled, paid Reservation (a day number divisible by 11).
  if (number % 11 === 0) {
    const cancelled = slots.find((s) => s.status === "cancelled");
    if (cancelled) cancelled.refund = true;
    else slots.push({ status: "cancelled", cake: false, refund: true });
  }

  // A cake on every third day, so that no three days in a row are without one.
  const storyHasCake = story.some((r) => r.status !== "cancelled" && r.items.some(([slug]) => bySlug.get(slug)!.madeToOrder));
  if (number % 3 === 0 && !storyHasCake) {
    const host = slots.find((s) => s.status === "pending") ?? slots.find((s) => s.status !== "cancelled" && !s.refund);
    if (host) host.cake = true;
    else {
      const status: Status = offset < 0 ? "picked_up" : offset === 0 ? "served" : rng.chance(0.5) ? "pending" : "confirmed";
      slots.push({ status, cake: true, refund: false });
    }
  }

  const count = Math.min(Math.max(target - story.length, slots.length), MAX_PER_DAY - story.length);
  while (slots.length < count) slots.push({ status: randomStatus(rng, offset), cake: false, refund: false });

  // Hours: the ones that the story does not use first, so a day has many different hours.
  const storyHours = new Set(story.map((r) => r.pickupTime.slice(0, 2)));
  const pool = [...rng.shuffle(HOURS.filter((h) => !storyHours.has(h))), ...rng.shuffle(HOURS.filter((h) => storyHours.has(h)))];
  const times = slots.map((slot) => {
    // A pending Reservation of today waits in the evening: it is not already late.
    const wantsLate = slot.status === "pending" && offset === 0;
    const at = wantsLate ? Math.max(0, pool.findIndex((h) => h >= "17")) : 0;
    const [hour] = pool.splice(at, 1);
    return `${hour}:${rng.pick(MINUTES)}`;
  });

  const names = rng.shuffle(NAMES);

  type Planned = { slot: Slot; time: string; index: number };
  // Pending ones first: they need a run with more than 10 pieces left. The rest in the order of the day.
  const order: Planned[] = slots.map((slot, index) => ({ slot, time: times[index], index }));
  order.sort((a, b) => Number(b.slot.status === "pending") - Number(a.slot.status === "pending") || a.time.localeCompare(b.time));

  const built = new Map<number, GeneratedReservation>();
  for (const { slot, time, index } of order) {
    const consumes = slot.status !== "cancelled";

    const eligible = () =>
      bakedAhead.flatMap((product) => {
        const run = servingRun(product.runs, date, time);
        if (!run || frozen.has(runKey(product.slug, run.ovenTime))) return [];
        const left = run.counterStock - (held.get(runKey(product.slug, run.ovenTime)) ?? 0);
        return left > 0 ? [{ product, ovenTime: run.ovenTime, left }] : [];
      });
    const take = (candidate: { product: DemoProduct; ovenTime: string }, quantity: number) => {
      if (consumes) held.set(runKey(candidate.product.slug, candidate.ovenTime), (held.get(runKey(candidate.product.slug, candidate.ovenTime)) ?? 0) + quantity);
    };

    let items: [string, number][] = [];
    let cake = slot.cake;
    let byPhone = false;

    if (!cake && slot.status === "pending") {
      // Over the Guest limit by pieces: more than 10 of one cheap Product.
      const candidates = eligible().filter((c) => c.left > GUEST_PIECES && c.product.priceMinor <= 1500);
      if (candidates.length > 0) {
        const chosen = rng.pick(candidates);
        const quantity = Math.min(chosen.left, GUEST_PIECES + 1 + rng.int(10));
        take(chosen, quantity);
        items = [[chosen.product.slug, quantity]];
      } else cake = true; // no run has room: a web cake order is over the limit as well
    }

    if (!cake && items.length === 0) {
      const phone = !slot.refund && slot.status !== "pending" && rng.chance(0.28);
      byPhone = phone;
      const budget = phone ? PHONE_TOTAL_MINOR : GUEST_TOTAL_MINOR;
      const lines = 1 + (rng.chance(0.55) ? 1 : 0) + (rng.chance(0.15) ? 1 : 0);
      let total = 0;
      for (const candidate of rng.shuffle(eligible()).slice(0, lines)) {
        const { product, left } = candidate;
        const wanted =
          product.priceMinor <= 1500
            ? 2 + rng.int(phone ? 13 : 7)
            : product.priceMinor <= 6000
              ? 1 + rng.int(phone ? 6 : 4)
              : 1 + rng.int(2);
        const quantity = Math.min(wanted, left, phone ? 20 : GUEST_PIECES, Math.floor((budget - total) / product.priceMinor));
        if (quantity < 1) continue;
        total += quantity * product.priceMinor;
        take(candidate, quantity);
        items.push([product.slug, quantity]);
      }
      if (items.length === 0) cake = true; // nothing is left to bake for this hour: a cake needs no Counter Stock
    }

    if (cake) {
      items = [[rng.pick(cakes).slug, 1]];
    }

    // Channel: Staff enter a confirmed cake by phone, and a web cake order is pending; a refunded Reservation was paid on the website.
    const channel: DemoReservation["channel"] = cake
      ? slot.status === "pending" ? "web" : "phone"
      : slot.status === "pending" || slot.refund ? "web" : byPhone || rng.chance(0.25) ? "phone" : "web";

    let payment: GeneratedReservation["payment"];
    if (slot.refund) payment = "refunded";
    else if (
      channel === "web" &&
      (slot.status === "picked_up" || slot.status === "served" || (slot.status === "confirmed" && offset >= 0)) &&
      rng.chance(0.3)
    ) {
      payment = "paid";
    }

    const noteDrawn = rng.chance(0.25);
    const note = cake ? rng.pick(CAKE_NOTES) : noteDrawn ? rng.pick(NOTES) : undefined;

    built.set(index, {
      dayOffset: offset,
      pickupTime: time,
      status: slot.status,
      channel,
      name: names[index],
      phone: phoneOf(date, index),
      ...(note ? { note } : {}),
      items,
      ...(payment ? { payment } : {}),
    });
  }

  return slots.map((_, i) => built.get(i)!).sort((a, b) => a.pickupTime.localeCompare(b.pickupTime));
}

/** +420 700 000 131 upward: 12 numbers for each date, and 60 dates before the numbers start again (the window has 21). */
function phoneOf(date: string, index: number): string {
  return `+420700000${131 + (dayNumber(date) % 60) * 12 + index}`;
}

/** All generated Reservations of the window, day by day, with the story counted in. */
export function generateReservations(input: GenerateInput): GeneratedReservation[] {
  const rows: GeneratedReservation[] = [];
  for (let offset = FIRST_OFFSET; offset <= LAST_OFFSET; offset++) rows.push(...generateDay(input, offset));
  return rows;
}
