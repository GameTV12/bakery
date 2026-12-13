/**
 * Scoring of the eval set (ticket 12): pure functions on the turns that a model gave. `scoreCase` marks each expected
 * request of one case, `summarize` adds the cases up per model and language, `formatMarkdown` prints the tables.
 */

import { estimateCostUsd } from "@/insights/usage";
import type { ModelCallLog } from "@/lib/model";
import { EVAL_LANGUAGES, type EvalLanguage, type Expected } from "./cases";

/** What the scoring needs of a Turn (`src/assistant/engine.ts`), with the Product as its slug. */
export type ScoredTurn = {
  kind: "answer" | "overloaded";
  cards: { slug: string; phrase: string }[];
  notices: { kind: string }[];
};

export type Hit = { top1: boolean; top4: boolean };

/**
 * One `Hit` per expected request. Cards are grouped by `phrase` in order of first appearance and the first card of a group
 * is its best match: an expected `{ slugs }` is a top-1 hit when some group's first card is one of the slugs, a top-4 hit
 * when one of the first four cards of some group is. `{ notBaked }` hits (both) when a "not_found" notice came.
 * An overloaded turn misses everything.
 */
export function scoreCase(expected: Expected[], turn: ScoredTurn): Hit[] {
  if (turn.kind === "overloaded") return expected.map(() => ({ top1: false, top4: false }));
  const groups = new Map<string, string[]>();
  for (const card of turn.cards) groups.set(card.phrase, [...(groups.get(card.phrase) ?? []), card.slug]);
  const notFound = turn.notices.some((notice) => notice.kind === "not_found");
  return expected.map((request) => {
    if ("notBaked" in request) return { top1: notFound, top4: notFound };
    const accepted = (slug: string) => request.slugs.includes(slug);
    return {
      top1: [...groups.values()].some((slugs) => accepted(slugs[0])),
      top4: [...groups.values()].some((slugs) => slugs.slice(0, 4).some(accepted)),
    };
  });
}

/** What model calls cost: the tokens and the time, summed over the calls of a run, a case or a burst request. */
export type CallSpend = Pick<ModelCallLog, "inputTokens" | "outputTokens" | "latencyMs">;

/** Why a case got no answer from the model: "rate_limited" is an HTTP 429, "other" is anything else. */
export type Failure = "rate_limited" | "other";

/** One case run on one model. `calls`, `latencyMs` and the tokens are those of all the case's messages. */
export type EvalRow = CallSpend & {
  /** The case's id in `cases.ts`, to find the row again in the raw JSON. */
  caseId: string;
  model: string;
  language: EvalLanguage;
  hits: Hit[];
  /** Model calls made, what the average latency is over. */
  calls: number;
  failure: Failure | null;
};

export type Stats = {
  cases: number;
  /** Expected requests: what the percentages are over, the rate-limited and failed cases included. */
  requests: number;
  /** Percent, 0 to 100. */
  top1: number;
  top4: number;
  /** Per model call (not per case, which may have several), rounded to whole milliseconds. */
  avgLatencyMs: number;
  /** Null when the model has no list price. */
  costUsd: number | null;
  /** Cases the Gateway refused with a 429: they count as misses, so a reader must see them. */
  rateLimited: number;
  /** Cases that failed for any other reason. */
  failed: number;
};

export type ModelSummary = { model: string; overall: Stats; byLanguage: (Stats & { language: EvalLanguage })[] };

const sumOf = (rows: EvalRow[], key: "inputTokens" | "outputTokens" | "latencyMs" | "calls") =>
  rows.reduce((total, row) => total + (row[key] ?? 0), 0);

function statsOf(model: string, rows: EvalRow[]): Stats {
  const hits = rows.flatMap((row) => row.hits);
  const percent = (count: number) => (hits.length === 0 ? 0 : (count / hits.length) * 100);
  return {
    cases: rows.length,
    requests: hits.length,
    top1: percent(hits.filter((hit) => hit.top1).length),
    top4: percent(hits.filter((hit) => hit.top4).length),
    avgLatencyMs: sumOf(rows, "calls") === 0 ? 0 : Math.round(sumOf(rows, "latencyMs") / sumOf(rows, "calls")),
    costUsd: estimateCostUsd(model, sumOf(rows, "inputTokens"), sumOf(rows, "outputTokens")),
    rateLimited: rows.filter((row) => row.failure === "rate_limited").length,
    failed: rows.filter((row) => row.failure === "other").length,
  };
}

/** Per model (in order of first appearance), over all its cases and per language. */
export function summarize(rows: EvalRow[]): ModelSummary[] {
  const models = [...new Set(rows.map((row) => row.model))];
  return models.map((model) => {
    const own = rows.filter((row) => row.model === model);
    const byLanguage = EVAL_LANGUAGES.filter((language) => own.some((row) => row.language === language)).map((language) => ({
      language,
      ...statsOf(model, own.filter((row) => row.language === language)),
    }));
    return { model, overall: statsOf(model, own), byLanguage };
  });
}

const cells = (label: string, s: Stats) =>
  `| ${label} | ${s.cases} | ${s.top1.toFixed(1)} % | ${s.top4.toFixed(1)} % | ${s.avgLatencyMs} ms | ${s.costUsd === null ? "—" : `$${s.costUsd.toFixed(4)}`} | ${s.rateLimited} | ${s.failed} |`;

const HEADER = "| Cases | Top-1 | Top-4 | Avg latency per call | Est. cost | Rate-limited | Failed |\n|---|---|---|---|---|---|---|---|";

/** The tables for the docs and the console: one comparison of the models, then one table per model. */
export function formatMarkdown(summary: ModelSummary[]): string {
  const comparison = `## All models\n\n| Model ${HEADER}\n${summary.map((m) => cells(m.model, m.overall)).join("\n")}`;
  const perModel = summary.map(
    (m) => `## ${m.model}\n\n| Language ${HEADER}\n${[...m.byLanguage.map((l) => cells(l.language, l)), cells("all", m.overall)].join("\n")}`,
  );
  return [comparison, ...perModel].join("\n\n") + "\n";
}
