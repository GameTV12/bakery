/**
 * Scoring of the Golden Set (ticket 09): pure functions on the answers that a model gave.
 * `scoreCase` marks one case, `summarize` adds the cases up overall, per language and per kind, and `formatReport`
 * writes the Markdown for `docs/ai-eval.md`. What counts as a criterion holding is in `checks.ts`.
 */

import { estimateCostUsd } from "@/insights/usage";
import type { Answer, AnswerNotice, AnswerCard } from "./checks";
import { holds } from "./checks";
import { EVAL_KINDS, EVAL_LANGUAGES, type Criterion, type EvalCase } from "./cases";

/**
 * Why a case got no answer: "overloaded" is a turn the engine gave up on, "rate_limited" an HTTP 429, "timeout" a message
 * that took too long, "other" anything else.
 */
export type RunError = "overloaded" | "rate_limited" | "timeout" | "other";

/** One case run on one model: the answer to each message, and what the calls cost. */
export type CaseRun = {
  /** One per message, in order; fewer when the case stopped on an error. */
  answers: Answer[];
  error: RunError | null;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

export type CaseResult = {
  id: string;
  language: EvalCase["language"];
  kind: EvalCase["kind"];
  passed: boolean;
  error: RunError | null;
  requiredFailed: Criterion[];
  forbiddenHeld: Criterion[];
  /** The desirable criteria met. None when the run has an error. */
  desirableMet: number;
  /** All the case's desirable criteria, whatever happened. */
  desirableTotal: number;
};

/** The error of a run: its own, else an overloaded turn, else a case that stopped short. */
function errorOf(evalCase: EvalCase, run: CaseRun): RunError | null {
  if (run.error) return run.error;
  if (run.answers.some((answer) => answer.kind === "overloaded")) return "overloaded";
  return run.answers.length < evalCase.messages.length ? "other" : null;
}

/** A case passes when every required criterion holds and no forbidden one does. An error fails it. */
export function scoreCase(evalCase: EvalCase, run: CaseRun): CaseResult {
  const error = errorOf(evalCase, run);
  const context = { answers: run.answers, pickup: evalCase.cart?.pickup ?? null };
  const requiredFailed = error ? [...evalCase.required] : evalCase.required.filter((c) => !holds(c.check, context));
  const forbiddenHeld = error ? [] : evalCase.forbidden.filter((c) => holds(c.check, context));
  return {
    id: evalCase.id,
    language: evalCase.language,
    kind: evalCase.kind,
    passed: error === null && requiredFailed.length === 0 && forbiddenHeld.length === 0,
    error,
    requiredFailed,
    forbiddenHeld,
    desirableMet: error ? 0 : evalCase.desirable.filter((c) => holds(c.check, context)).length,
    desirableTotal: evalCase.desirable.length,
  };
}

export type Stats = {
  /** What the row is for: a language, a kind, or "all". */
  label: string;
  cases: number;
  passed: number;
  /** Percent, 0 to 100. */
  passRate: number;
  desirableMet: number;
  desirableTotal: number;
  /** Percent of all desirable criteria, 0 to 100; 0 when there are none. */
  desirableShare: number;
};

const percent = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

function statsOf(label: string, results: CaseResult[]): Stats {
  const passed = results.filter((r) => r.passed).length;
  const desirableMet = results.reduce((sum, r) => sum + r.desirableMet, 0);
  const desirableTotal = results.reduce((sum, r) => sum + r.desirableTotal, 0);
  return {
    label,
    cases: results.length,
    passed,
    passRate: percent(passed, results.length),
    desirableMet,
    desirableTotal,
    desirableShare: percent(desirableMet, desirableTotal),
  };
}

export type Summary = { overall: Stats; byLanguage: Stats[]; byKind: Stats[] };

/** The results of a run added up overall, per language and per kind (only those that have cases, in the set's order). */
export function summarize(results: CaseResult[]): Summary {
  const byLabel = (key: "language" | "kind", labels: readonly string[]) =>
    labels.filter((label) => results.some((r) => r[key] === label)).map((label) => statsOf(label, results.filter((r) => r[key] === label)));
  return { overall: statsOf("all", results), byLanguage: byLabel("language", EVAL_LANGUAGES), byKind: byLabel("kind", EVAL_KINDS) };
}

const pct = (value: number) => `${value.toFixed(1)} %`;

const statsRow = (s: Stats) => `| ${s.label} | ${s.cases} | ${s.passed} | ${pct(s.passRate)} | ${s.desirableMet} of ${s.desirableTotal} | ${pct(s.desirableShare)} |`;

const statsTable = (title: string, rows: Stats[]) =>
  `| ${title} | Cases | Passed | Pass rate | Desirable met | Desirable share |\n|---|---|---|---|---|---|\n${rows.map(statsRow).join("\n")}`;

function describeNotice(notice: AnswerNotice): string {
  switch (notice.kind) {
    case "not_found":
    case "no_more":
      return `${notice.kind} "${notice.phrase}"`;
    case "too_many":
      return `too_many ${notice.phrases.map((p) => `"${p}"`).join(", ")}`;
    case "unavailable":
      return `unavailable ${notice.slug} (next ${notice.next ? `${notice.next.date} ${notice.next.time}` : "never"})`;
  }
}

const describeCard = (card: AnswerCard) => `${card.slug} ${card.quantity} ks (${card.action})`;

const REPLY_SHOWN = 200;

/** What the answer to the last message had, for a reader who wants to see why a case failed. */
function describeAnswer(answer: Answer): string {
  const reply = answer.reply.replace(/\s+/g, " ").trim();
  return [
    `- Cards: ${answer.cards.length === 0 ? "none" : answer.cards.map(describeCard).join(", ")}`,
    `- Notices: ${answer.notices.length === 0 ? "none" : answer.notices.map(describeNotice).join("; ")}`,
    `- Question: ${answer.question ? `${answer.question.text} (${answer.question.options.join(" / ")})` : "none"}`,
    `- Language: ${answer.language} (locale ${answer.locale})`,
    `- Reply: ${reply.length > REPLY_SHOWN ? `${reply.slice(0, REPLY_SHOWN)}…` : reply}`,
  ].join("\n");
}

function describeFailure(evalCase: EvalCase, result: CaseResult, run: CaseRun): string {
  const last = run.answers.at(-1);
  return [
    `### ${evalCase.id} · ${evalCase.language} · ${evalCase.kind}`,
    "",
    evalCase.messages.map((message) => `> ${message}`).join("\n>\n"),
    "",
    ...(result.error ? [`Error: ${result.error}`, ""] : []),
    ...(result.error || result.requiredFailed.length === 0 ? [] : ["Failed required:", ...result.requiredFailed.map((c) => `- ${c.text}`), ""]),
    ...(result.forbiddenHeld.length === 0 ? [] : ["Held forbidden:", ...result.forbiddenHeld.map((c) => `- ${c.text}`), ""]),
    ...(last ? ["Answer to the last message:", describeAnswer(last)] : ["No answer to the last message."]),
  ].join("\n");
}

/** The Markdown of one run: the totals, then each failed case. `cases` and `runs` are parallel. */
export function formatReport({ model, date, cases, runs }: { model: string; date: string; cases: EvalCase[]; runs: CaseRun[] }): string {
  const results = cases.map((evalCase, index) => scoreCase(evalCase, runs[index]));
  const { overall, byLanguage, byKind } = summarize(results);
  const sum = (key: "calls" | "inputTokens" | "outputTokens" | "latencyMs") => runs.reduce((total, run) => total + run[key], 0);
  const cost = estimateCostUsd(model, sum("inputTokens"), sum("outputTokens"));
  const seconds = (ms: number) => (ms / 1000).toFixed(1);
  const failed = results.flatMap((result, index) => (result.passed ? [] : [describeFailure(cases[index], result, runs[index])]));

  return [
    `# ${model}, ${date}`,
    "",
    `- **Pass rate:** ${overall.passed} of ${overall.cases} cases (${pct(overall.passRate)})`,
    `- **Desirable share:** ${overall.desirableMet} of ${overall.desirableTotal} criteria (${pct(overall.desirableShare)})`,
    `- Calls: ${sum("calls")}, tokens: ${sum("inputTokens")} in, ${sum("outputTokens")} out, time: ${seconds(sum("latencyMs"))} s`,
    `- Estimated cost: ${cost === null ? "no list price" : `$${cost.toFixed(4)}`}`,
    "",
    "## Per language",
    "",
    statsTable("Language", [overall, ...byLanguage]),
    "",
    "## Per kind",
    "",
    statsTable("Kind", [overall, ...byKind]),
    "",
    `## Failed cases (${failed.length})`,
    "",
    failed.length === 0 ? "None." : failed.join("\n\n"),
    "",
  ].join("\n");
}
