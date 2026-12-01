/**
 * The evening feedback and the suggested Counter Stock: Staff record a Run Result for each Bake Run
 * (pieces left over, or the time it sold out) and the Run Results of the last four same weekdays point to a
 * Counter Stock for a coming day. The rule is in `suggestion.ts`; this loads and stores the data.
 */

import { eq, inArray } from "drizzle-orm";
import { bakePlan } from "@/bake-plan/service";
import type { Database } from "@/db/client";
import { runResults } from "@/db/schema";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import { addDays, clockTimeOf, isClockTime, now, pragueDate, pragueInstant, pragueTime, sellingStart } from "@/lib/clock";
import type { SaveResult } from "@/lib/save-result";
import { type DayRun, dayRuns } from "@/schedule/service";
import { loadSettings } from "@/settings/service";
import { isEveningDay, isSuggestionDay, SUGGESTION_WEEKS } from "./fields";
import { type DayResult, suggestCounterStock } from "./suggestion";

/** What was recorded about a run: exactly one of the two is set. */
export type RecordedResult = { leftover: number | null; soldOutAt: string | null };

export type EveningRun = {
  productId: number;
  name: string;
  ovenTime: string;
  /** The Counter Stock of the run that day. */
  counterStock: number;
  /** What was left for the counter (a late cancellation adds to it). A leftover is counted out of this. */
  counterPieces: number;
  result: RecordedResult | null;
};

/**
 * The Bake Runs of a day that Staff can record: those whose oven time has passed and that had pieces for the
 * counter, and those that already have a Run Result. Made-to-order Products are not in it (no Counter Stock).
 * Today's numbers are read fresh. A past day shows the numbers its Run Result was recorded with, because the
 * Standard Schedule may have changed since (a change of it pins the last days that have no Run Result yet, see
 * `keepFinalRuns`); so does a run that has nothing for the counter any more.
 */
export async function eveningRuns(db: Database, date: string, locale: Locale = DEFAULT_LOCALE): Promise<EveningRun[]> {
  const at = now();
  const today = pragueDate(at);
  const [runs, plan, stored] = await Promise.all([
    dayRuns(db, date, locale),
    bakePlan(db, date, { locale }),
    db.select().from(runResults).where(eq(runResults.bakeDate, date)),
  ]);

  return runs.flatMap((run) => {
    const own = stored.find((r) => r.productId === run.productId && r.ovenTime === run.ovenTime);
    const counterPieces = plan.runs.find((p) => p.productId === run.productId && p.ovenTime === run.ovenTime)?.counter ?? 0;
    const baked = pragueInstant(date, run.ovenTime) <= at;
    if (!own && !(baked && counterPieces > 0)) return [];

    const recorded = own !== undefined && (date < today || counterPieces === 0);
    return [
      {
        productId: run.productId,
        name: run.name,
        ovenTime: run.ovenTime,
        counterStock: recorded ? own.counterStock : run.counterStock,
        counterPieces: recorded ? own.counterPieces : counterPieces,
        result: own ? { leftover: own.leftover, soldOutAt: own.soldOutAt } : null,
      },
    ];
  });
}

/** What the evening form sends: `leftover` is null when the box is empty and NaN when it holds something that is no number. */
export type RunResultInput = {
  productId: number;
  date: string;
  ovenTime: string;
  leftover: number | null;
  soldOutAt: string | null;
};

export type RunResultError = "day" | "empty" | "both" | "leftover" | "soldOutAt";

const ERROR_ORDER: RunResultError[] = ["day", "empty", "both", "leftover", "soldOutAt"];

/**
 * Stores the Run Result of one run (a second save of the same run replaces the first). Today and the 7
 * days before it only. Exactly one of `leftover` (a whole number up to the pieces that were left for the counter)
 * and `soldOutAt` (from the later of opening and the oven time up to closing, not in the future today).
 * Not found: the run is not one of `eveningRuns`.
 */
export async function recordRunResult(db: Database, input: RunResultInput): Promise<SaveResult<RunResultError>> {
  const { productId, date, ovenTime, leftover } = input;
  const soldOutAt = input.soldOutAt === null ? null : clockTimeOf(input.soldOutAt.trim());
  const at = now();
  const today = pragueDate(at);

  const errors = new Set<RunResultError>();
  if (!isEveningDay(date, today)) errors.add("day");
  if (leftover === null && soldOutAt === null) errors.add("empty");
  if (leftover !== null && soldOutAt !== null) errors.add("both");
  if (soldOutAt !== null && !isClockTime(soldOutAt)) errors.add("soldOutAt");
  if (leftover !== null && !(Number.isInteger(leftover) && leftover >= 0)) errors.add("leftover");
  const ordered = () => ERROR_ORDER.filter((code) => errors.has(code));
  if (errors.has("day")) return { kind: "invalid", errors: ordered() };

  const run = (await eveningRuns(db, date)).find((r) => r.productId === productId && r.ovenTime === ovenTime);
  if (!run) return { kind: "not_found" };

  if (leftover !== null && leftover > run.counterPieces) errors.add("leftover");
  if (soldOutAt !== null && isClockTime(soldOutAt)) {
    const { opensAt, closesAt } = await loadSettings(db);
    const from = sellingStart(ovenTime, opensAt);
    if (soldOutAt < from || soldOutAt > closesAt || (date === today && soldOutAt > pragueTime(at))) errors.add("soldOutAt");
  }
  if (errors.size > 0) return { kind: "invalid", errors: ordered() };

  const values = {
    productId,
    bakeDate: date,
    ovenTime,
    counterStock: run.counterStock,
    counterPieces: run.counterPieces,
    leftover,
    soldOutAt,
  };
  await db
    .insert(runResults)
    .values(values)
    .onConflictDoUpdate({
      target: [runResults.productId, runResults.bakeDate, runResults.ovenTime],
      set: { counterStock: values.counterStock, counterPieces: values.counterPieces, leftover, soldOutAt },
    });
  return { kind: "saved" };
}

export type HistoryEntry = DayResult & { date: string };

export type SuggestedRun = DayRun & {
  /** The Run Results of the same run on the last four same weekdays, newest first. */
  history: HistoryEntry[];
  /** The Counter Stock they point to; null when there are fewer than two. */
  suggestion: number | null;
  /**
   * Is there something to accept? A suggestion is there, and it differs from the Standard Schedule's number or (for a run
   * that is not locked) from the day's. A locked run is judged by the Standard Schedule only: accepting for every such
   * weekday never reaches it, so its card goes away once the Standard Schedule says what the suggestion says.
   */
  toAccept: boolean;
  /** The scope that is ticked on the card: "day" when only that day's own number is off the suggestion, otherwise "weekday". */
  defaultScope: "weekday" | "day";
};

/** The Bake Runs of a day from tomorrow to a week from today, each with its history and its suggestion. Other days: nothing. */
export async function suggestions(db: Database, date: string, locale: Locale = DEFAULT_LOCALE): Promise<SuggestedRun[]> {
  const today = pragueDate(now());
  if (!isSuggestionDay(date, today)) return [];

  const runs = await dayRuns(db, date, locale);
  const dates = Array.from({ length: SUGGESTION_WEEKS }, (_, i) => addDays(date, -7 * (i + 1)));
  const [results, { opensAt, closesAt }] = await Promise.all([
    db.select().from(runResults).where(inArray(runResults.bakeDate, dates)),
    loadSettings(db),
  ]);

  return runs.map((run) => {
    const history = dates.flatMap((day): HistoryEntry[] => {
      const result = results.find((r) => r.bakeDate === day && r.productId === run.productId && r.ovenTime === run.ovenTime);
      return result
        ? [{ date: day, counterStock: result.counterStock, counterPieces: result.counterPieces, leftover: result.leftover, soldOutAt: result.soldOutAt }]
        : [];
    });
    const suggestion = suggestCounterStock(history, { ovenTime: run.ovenTime, opensAt, closesAt });
    const toAccept = suggestion !== null && (suggestion !== run.standard || (!run.locked && suggestion !== run.counterStock));
    const defaultScope = !run.locked && run.counterStock !== suggestion && run.overridden ? "day" : "weekday";
    return { ...run, history, suggestion, toAccept, defaultScope };
  });
}
