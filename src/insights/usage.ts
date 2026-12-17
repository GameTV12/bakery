/**
 * The AI usage of the bakery: every call to the language model is stored (`recordModelCall`) and the owner's page reads
 * the calls, tokens, latency and an estimated cost per Prague day and model. The cost is an estimate at list prices.
 */

import { gte } from "drizzle-orm";
import type { Database } from "@/db/client";
import { modelCalls } from "@/db/schema";
import { addDays, DAY_MS, now, pragueDate } from "@/lib/clock";
import type { ModelCallLog } from "@/lib/model";

/**
 * List prices in US dollars per 1 million tokens. Only an estimate: the demo runs on the free tier of the Gateway and what
 * a real bill says can differ (discounts, cached tokens). A model that is not here has no cost ("—" on the page).
 */
const PRICES: Record<string, { input: number; output: number }> = {
  "openai/gpt-4.1-mini": { input: 0.4, output: 1.6 },
  "openai/gpt-4.1-nano": { input: 0.1, output: 0.4 },
  "openai/gpt-4o-mini": { input: 0.15, output: 0.6 },
  "google/gemini-2.5-flash-lite": { input: 0.1, output: 0.4 },
  "alibaba/qwen3.7-flash": { input: 0.03, output: 0.13 },
  fake: { input: 0, output: 0 },
};

/** The estimated cost in USD, or null when the model has no list price here. */
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const price = PRICES[model];
  return price ? (inputTokens * price.input + outputTokens * price.output) / 1_000_000 : null;
}

export type CallRow = Pick<ModelCallLog, "model" | "inputTokens" | "outputTokens" | "latencyMs" | "outcome"> & { at: Date };

export type UsageTotals = {
  calls: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  /** Rounded to whole milliseconds. */
  avgLatencyMs: number;
  /** Null when a model has no list price. */
  costUsd: number | null;
};
export type UsageDay = UsageTotals & { /** Prague date, YYYY-MM-DD. */ date: string; model: string };
export type UsageModel = UsageTotals & { model: string };
export type Usage = { days: UsageDay[]; models: UsageModel[]; total: UsageTotals };

/** Sums one group of calls of one model. */
function totalsOf(rows: CallRow[]): UsageTotals {
  const inputTokens = rows.reduce((sum, r) => sum + (r.inputTokens ?? 0), 0);
  const outputTokens = rows.reduce((sum, r) => sum + (r.outputTokens ?? 0), 0);
  return {
    calls: rows.length,
    failed: rows.filter((r) => r.outcome === "failed").length,
    inputTokens,
    outputTokens,
    avgLatencyMs: rows.length === 0 ? 0 : Math.round(rows.reduce((sum, r) => sum + r.latencyMs, 0) / rows.length),
    costUsd: rows.length === 0 ? 0 : estimateCostUsd(rows[0].model, inputTokens, outputTokens),
  };
}

/** Groups in the order the keys first appear, the items of a group in their order. One pass; the key is computed once per item. */
function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

/** Per Prague day and model, per model over all the rows, and in all. Pure. */
export function summarizeUsage(rows: CallRow[]): Usage {
  const days = [...groupBy(rows, (r) => `${pragueDate(r.at)}|${r.model}`)].map(([key, group]) => {
    const [date, model] = [key.slice(0, key.indexOf("|")), group[0].model];
    return { date, model, ...totalsOf(group) };
  });
  days.sort((a, b) => b.date.localeCompare(a.date) || a.model.localeCompare(b.model));

  const models = [...groupBy(rows, (r) => r.model)].map(([model, group]) => ({ model, ...totalsOf(group) }));
  models.sort((a, b) => b.calls - a.calls || a.model.localeCompare(b.model));

  const costs = models.map((m) => m.costUsd);
  const total: UsageTotals = {
    ...totalsOf(rows),
    costUsd: costs.some((c) => c === null) ? null : costs.reduce<number>((sum, c) => sum + (c ?? 0), 0),
  };
  return { days, models, total };
}

/** Stores one model call, at the time of now. */
export async function recordModelCall(db: Database, log: ModelCallLog): Promise<void> {
  await db.insert(modelCalls).values({ ...log, at: now() });
}

/** The usage of the last `days` Prague days, today included. */
export async function aiUsage(db: Database, { days }: { days: number }): Promise<Usage> {
  const first = addDays(pragueDate(now()), -(days - 1));
  // A day more than needed on the SQL side (the offset of Prague is at most 2 hours); the exact cut is by Prague date.
  const since = new Date(now().getTime() - (days + 1) * DAY_MS);
  const rows = await db
    .select({
      at: modelCalls.at,
      model: modelCalls.model,
      inputTokens: modelCalls.inputTokens,
      outputTokens: modelCalls.outputTokens,
      latencyMs: modelCalls.latencyMs,
      outcome: modelCalls.outcome,
    })
    .from(modelCalls)
    .where(gte(modelCalls.at, since));
  return summarizeUsage(
    rows.filter((r) => pragueDate(r.at) >= first).map((r) => ({ ...r, outcome: r.outcome === "failed" ? "failed" : "ok" })),
  );
}
