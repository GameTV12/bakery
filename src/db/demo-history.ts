/**
 * Synthetic Run Results for the demo: eight weeks of evenings, so the suggestions of ticket 23 show up. Pure and
 * deterministic: everything that looks like chance is a hash of the Product, the oven time and the date.
 *
 * Every run has a demand factor (demand as a share of its Counter Stock) with a small weekday effect and some noise.
 * Demand below the Counter Stock leaves the difference over; demand at or above it sells the run out, at the time
 * that the suggestion rule (`src/end-of-day/suggestion.ts`) reads back as that demand.
 */

import { addDays, isoWeekday, minutesOf, sellingStart } from "../lib/clock";
import type { DemoProduct } from "./demo-data";

export const DEMO_HISTORY_DAYS = 56;

export type DemoRunResult = {
  slug: string;
  bakeDate: string;
  ovenTime: string;
  counterStock: number;
  counterPieces: number;
  leftover: number | null;
  soldOutAt: string | null;
};

type Hours = { opensAt: string; closesAt: string };

/** A well-known run is pinned: the demo says "Rohlíky 06:00 sell out around 11:00, Housky 06:00 have 40% left". */
const PINNED_FACTORS: Record<string, number> = { "rohlik|06:00": 1.42, "houska|06:00": 0.6 };
/** The others: some well under their Counter Stock, some about right, some over. */
const FACTORS = [0.55, 0.75, 0.9, 1.0, 1.1, 1.25, 1.45];
/** Monday ... Sunday. */
const WEEKDAY_EFFECT = [0.96, 0.97, 1.0, 1.0, 1.04, 1.07, 1.02];
const SLOT_MINUTES = 15;

/** A number in [0, 1) that depends on the text only (FNV-1a, then a finaliser). */
function unit(text: string): number {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return hash / 2 ** 32;
}

const timeOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** The results of the `DEMO_HISTORY_DAYS` days before `today` for every Product that is baked ahead (not made to order). */
export function demoRunResults(today: string, products: Pick<DemoProduct, "slug" | "madeToOrder" | "runs">[], hours: Hours): DemoRunResult[] {
  const rows: DemoRunResult[] = [];
  for (let back = DEMO_HISTORY_DAYS; back >= 1; back--) {
    const bakeDate = addDays(today, -back);
    const weekday = isoWeekday(bakeDate);
    for (const product of products.filter((p) => !p.madeToOrder)) {
      for (const run of product.runs) {
        if (run.counterStock <= 0 || !run.weekdays.includes(weekday)) continue;
        const key = `${product.slug}|${run.ovenTime}`;
        const factor = PINNED_FACTORS[key] ?? FACTORS[Math.floor(unit(`${key}|factor`) * FACTORS.length)];
        const demand = Math.round(run.counterStock * factor * WEEKDAY_EFFECT[weekday - 1] * (0.92 + 0.16 * unit(`${key}|${bakeDate}`)));

        const base = { slug: product.slug, bakeDate, ovenTime: run.ovenTime, counterStock: run.counterStock, counterPieces: run.counterStock };
        if (demand < run.counterStock) {
          rows.push({ ...base, leftover: run.counterStock - demand, soldOutAt: null });
          continue;
        }
        // The rule reads a sold-out time as demand = pieces * (1 + r / 2): r is the share of the selling time left.
        const share = Math.min(1, 2 * (demand / run.counterStock - 1));
        const start = minutesOf(sellingStart(run.ovenTime, hours.opensAt));
        const closes = minutesOf(hours.closesAt);
        const slot = Math.round((closes - share * (closes - start)) / SLOT_MINUTES) * SLOT_MINUTES;
        rows.push({ ...base, leftover: null, soldOutAt: timeOf(Math.min(closes, Math.max(start, slot))) });
      }
    }
  }
  return rows;
}
