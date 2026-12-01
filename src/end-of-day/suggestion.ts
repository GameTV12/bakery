/**
 * The suggested Counter Stock of a Bake Run, from the Run Results of its last same weekdays. Pure.
 *
 * The demand of a day, in Counter Stock terms, is what walk-in customers wanted plus what late Reservations
 * took from the Counter Stock (`counterStock - counterPieces`, never below 0: a late cancellation puts pieces
 * back on the counter, which is no demand to subtract). With leftovers, walk-in demand is what was sold at the
 * counter. A run that sold out says only that demand was at least the pieces: the earlier it sold out, the
 * more it adds (up to half of the pieces, for a run that sold out as selling began).
 */

import { minutesOf, sellingStart } from "@/lib/clock";
import { COUNTER_STOCK_MAX } from "@/schedule/fields";

/** What Staff recorded about one Bake Run, with the numbers the run had that day. Exactly one of `leftover` and `soldOutAt` is set. */
export type DayResult = {
  /** The Counter Stock of the run that day. */
  counterStock: number;
  /** What was really left for the counter (the plan's `counter`: a late cancellation adds to it). */
  counterPieces: number;
  leftover: number | null;
  /** "HH:mm", Prague wall clock. */
  soldOutAt: string | null;
};

export type SuggestionRun = { ovenTime: string; opensAt: string; closesAt: string };

/** One odd day must not move the number: fewer results than this give no suggestion. */
export const MIN_RESULTS = 2;
/** A run that sold out as selling began wanted this much more than it had. */
const SOLD_OUT_BONUS = 0.5;

/** The share (0..1) of the selling time, from the later of opening and the oven time to closing, that was left at `time`. */
function shareLeft(time: string, { ovenTime, opensAt, closesAt }: SuggestionRun): number {
  const start = minutesOf(sellingStart(ovenTime, opensAt));
  const span = minutesOf(closesAt) - start;
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, (minutesOf(closesAt) - minutesOf(time)) / span));
}

function demandOf(result: DayResult, run: SuggestionRun): number {
  const lateReserved = Math.max(0, result.counterStock - result.counterPieces);
  const walkIn =
    result.soldOutAt !== null
      ? result.counterPieces * (1 + SOLD_OUT_BONUS * shareLeft(result.soldOutAt, run))
      : result.counterPieces - (result.leftover ?? 0);
  return walkIn + lateReserved;
}

/** The Counter Stock the results point to, or null when there are too few of them. */
export function suggestCounterStock(results: DayResult[], run: SuggestionRun): number | null {
  if (results.length < MIN_RESULTS) return null;
  const average = results.reduce((sum, result) => sum + demandOf(result, run), 0) / results.length;
  return Math.min(COUNTER_STOCK_MAX, Math.max(0, Math.round(average)));
}
