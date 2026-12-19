/**
 * Scores a saved run of the Golden Set again (`npm run eval:ai -- --rescore <file>`): the answers that a model gave
 * are in `eval-results/<timestamp>.json`, the cases and their checks are the current ones. No database, no model.
 */

import { EVAL_CASES, type EvalCase } from "./cases";
import { type CaseRun, formatReport } from "./score";

/** What `scripts/ai-eval.mts` writes to `eval-results/<timestamp>.json`; the report and the rest of it are not needed. */
export type SavedRun = { at: string; model: string; runs: (CaseRun & { caseId: string })[] };

const isSavedRun = (value: unknown): value is SavedRun => {
  const saved = value as Partial<SavedRun> | null;
  return typeof saved === "object" && saved !== null && typeof saved.at === "string" && typeof saved.model === "string" && Array.isArray(saved.runs);
};

/** The Markdown report of the saved answers scored with `cases`. Throws when the file is not a saved run or lacks a case. */
export function rescoreReport(saved: SavedRun, cases: EvalCase[] = EVAL_CASES): string {
  if (!isSavedRun(saved)) throw new Error("This is not a saved run: it needs `at`, `model` and `runs`.");
  const runs = cases.map((evalCase) => {
    const found = saved.runs.find((run) => run.caseId === evalCase.id);
    if (!found) throw new Error(`The saved run has no case ${evalCase.id}.`);
    return found;
  });
  return formatReport({ model: saved.model, date: saved.at.slice(0, 10), cases, runs });
}
