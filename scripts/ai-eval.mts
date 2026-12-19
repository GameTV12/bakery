import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gateway } from "ai";
import { closeDb, getDb } from "../src/db/client";
import { seedDemo } from "../src/db/seed";
import { emptyConversation } from "../src/assistant/conversation";
import { buildAssistantCall } from "../src/assistant/prompt";
import { EVAL_CASES } from "../src/eval/cases";
import { GatewayRefused, loadEvalWorld, MESSAGE_TIMEOUT_MS, runCase, statusOf } from "../src/eval/run";
import { rescoreReport } from "../src/eval/rescore";
import { type CaseRun, formatReport, scoreCase } from "../src/eval/score";
import { estimateCostUsd } from "../src/insights/usage";
import { setNow } from "../src/lib/clock";
import { createGatewayModel, DEFAULT_MODEL_ID } from "../src/lib/model";
import { E2E_FIXED_NOW, EVAL_DATABASE_URL, ensureDatabase, migrateDatabase, resetDatabase } from "../tests/support/database";

// Run through `npm run eval:ai` (the Golden Set) or `npm run eval:ai -- --burst` (the free-tier limits).
// It calls a real model through the Vercel AI Gateway and spends credit, so it is not part of `npm test` or CI.
// It never touches the app's database: it seeds the demo into its own, EVAL_DATABASE_URL (default: the Docker test
// server's bakery_eval_test, see `npm run test:db`), with the clock fixed at the e2e instant.
// One model per run: AI_MODEL, as the app reads it (default: the app's own, see src/lib/model.ts). To compare models,
// run it once for each: `AI_MODEL=google/gemini-2.5-flash-lite npm run eval:ai`.
// Each of the 49 cases of .scratch/hand-in/golden-set.md starts from an empty conversation with its own Cart, and every
// message gets 60 s. The answers are scored by code (src/eval/score.ts) and the Markdown report is printed, to paste
// into docs/ai-eval.md. Every answer is kept in eval-results/<timestamp>.json.
// --rescore <file> scores the answers of a saved run (eval-results/<timestamp>.json) again with the current cases and
// checks and prints the report. It uses no database and calls no model.
// Options: --pause-ms N  the pause before every message (default 13000: the free tier allows 5 requests per minute per
// model, so 429s would fail cases);  --burst  send 10 real-size requests, one every 6 seconds, on the model of the run.

const BURST_REQUESTS = 10;
const BURST_GAP_MS = 6_000;
const DEFAULT_PAUSE_MS = 13_000;

/** What model calls cost: the tokens and the time, summed over the calls of a case or a burst request. */
type CallSpend = { inputTokens: number | null; outputTokens: number | null; latencyMs: number };

const refusal = (error: unknown): GatewayRefused | null => {
  const status = statusOf(error);
  return status === 401 || status === 403 ? new GatewayRefused(status) : null;
};

function parseArgs(argv: string[]): { burst: boolean; pauseMs: number; rescore: string | null } {
  const pauseAt = argv.indexOf("--pause-ms");
  const pauseArg = pauseAt < 0 ? undefined : argv[pauseAt + 1];
  const pauseMs = pauseArg !== undefined && Number.isFinite(Number(pauseArg)) && Number(pauseArg) >= 0 ? Number(pauseArg) : DEFAULT_PAUSE_MS;
  const rescoreAt = argv.indexOf("--rescore");
  return { burst: argv.includes("--burst"), pauseMs, rescore: rescoreAt < 0 ? null : (argv[rescoreAt + 1] ?? "") };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

function writeResults(name: string, data: unknown): string {
  mkdirSync("eval-results", { recursive: true });
  const file = `eval-results/${name}.json`;
  writeFileSync(file, JSON.stringify(data, null, 2));
  return file;
}

/** Its own database, seeded with the demo at the fixed instant, and what the engine needs from it. */
async function prepare() {
  await ensureDatabase(EVAL_DATABASE_URL);
  await migrateDatabase(EVAL_DATABASE_URL);
  await resetDatabase(EVAL_DATABASE_URL);
  // Set before the first getDb(): the app's DATABASE_URL (possibly production) is never read.
  process.env.DATABASE_URL = EVAL_DATABASE_URL;
  setNow(E2E_FIXED_NOW);
  const db = getDb();
  await seedDemo(db);
  return loadEvalWorld(db, new Date(E2E_FIXED_NOW));
}

async function runEval(modelId: string, pauseMs: number): Promise<void> {
  const world = await prepare();
  const spent = { calls: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 };
  const model = createGatewayModel({
    model: modelId,
    timeoutMs: MESSAGE_TIMEOUT_MS,
    onCall: (log) => {
      spent.calls += 1;
      spent.inputTokens += log.inputTokens ?? 0;
      spent.outputTokens += log.outputTokens ?? 0;
      spent.latencyMs += log.latencyMs;
    },
  });

  const runs: CaseRun[] = [];
  let first = true;
  for (const evalCase of EVAL_CASES) {
    const before = { ...spent };
    // A pause before every message: the free tier allows 5 requests per minute per model, and a 429 would fail the case.
    const pause = async () => {
      if (!first) await sleep(pauseMs);
      first = false;
    };
    const { answers, error } = await runCase(model, evalCase, world, { pause });
    const run: CaseRun = {
      answers,
      error,
      calls: spent.calls - before.calls,
      inputTokens: spent.inputTokens - before.inputTokens,
      outputTokens: spent.outputTokens - before.outputTokens,
      latencyMs: spent.latencyMs - before.latencyMs,
    };
    runs.push(run);
    const result = scoreCase(evalCase, run);
    console.log(`${evalCase.id}  ${result.passed ? "pass" : "FAIL"}  ${run.latencyMs} ms${error ? `  (${error})` : ""}`);
  }

  const date = new Date().toISOString().slice(0, 10);
  const report = formatReport({ model: modelId, date, cases: EVAL_CASES, runs });
  console.log(`\n${report}`);
  const raw = { at: new Date().toISOString(), model: modelId, pauseMs, runs: EVAL_CASES.map((evalCase, index) => ({ caseId: evalCase.id, messages: evalCase.messages, ...runs[index] })), report };
  console.log(`Raw answers: ${writeResults(stamp(), raw)}`);
}

type BurstResult = {
  request: number;
  startedAtMs: number;
  /** "not_sent": the Gateway had refused an earlier request (401 or 403), so this one was never sent. */
  outcome: "ok" | "http_error" | "error" | "not_sent";
  status: number | null;
  message: string | null;
} & CallSpend;

type Credits = { balance: string; totalUsed: string };

async function credits(): Promise<Credits | string> {
  try {
    return await gateway.getCredits();
  } catch (error) {
    return `not available: ${error instanceof Error ? error.message : "unknown error"}`;
  }
}

/** The credit the burst used by both of the Gateway's figures; null when `getCredits()` failed before or after. */
function creditUsed(before: Credits | string, after: Credits | string): { byTotalUsed: number; byBalance: number } | null {
  if (typeof before === "string" || typeof after === "string") return null;
  const used = { byTotalUsed: Number(after.totalUsed) - Number(before.totalUsed), byBalance: Number(before.balance) - Number(after.balance) };
  return Number.isFinite(used.byTotalUsed) && Number.isFinite(used.byBalance) ? used : null;
}

/** 10 real-size requests (the real prompt with the full catalog), one every 6 seconds, with no retry, so every 429 shows. */
async function runBurst(modelId: string): Promise<void> {
  const { catalog } = await prepare();
  const creditsBefore = await credits();
  console.log(`Burst on ${modelId}: ${BURST_REQUESTS} requests, one every ${BURST_GAP_MS / 1000} s. Credits before:`, creditsBefore);

  const began = performance.now();
  // After a refusal (401 or 403) the rest would be refused too: they are not sent.
  let refused: GatewayRefused | null = null;
  const requests = Array.from({ length: BURST_REQUESTS }, (_, index) => async (): Promise<BurstResult> => {
    const text = EVAL_CASES[index % EVAL_CASES.length].messages.at(-1) ?? "";
    const call = buildAssistantCall({ text, catalog, conversation: emptyConversation(), cart: [], notAvailable: [] });
    const spent: CallSpend = { inputTokens: null, outputTokens: null, latencyMs: 0 };
    const model = createGatewayModel({
      model: modelId,
      maxRetries: 0,
      onCall: (log) => {
        Object.assign(spent, { inputTokens: log.inputTokens, outputTokens: log.outputTokens, latencyMs: log.latencyMs });
      },
    });
    const startedAtMs = Math.round(performance.now() - began);
    if (refused) return { request: index + 1, startedAtMs, outcome: "not_sent", status: null, message: "the Gateway refused an earlier request", ...spent };
    try {
      await model.generate(call);
      return { request: index + 1, startedAtMs, outcome: "ok", status: null, message: null, ...spent };
    } catch (error) {
      refused ??= refusal(error);
      const status = statusOf(error);
      const message = error instanceof Error ? error.message.slice(0, 200) : "unknown error";
      return { request: index + 1, startedAtMs, outcome: status === null ? "error" : "http_error", status, message, ...spent };
    }
  });

  const running = requests.map(
    (send, index) =>
      new Promise<BurstResult>((resolve, reject) => {
        setTimeout(() => send().then(resolve, reject), index * BURST_GAP_MS);
      }),
  );
  const results = await Promise.all(running);
  if (refused) throw refused;
  const creditsAfter = await credits();

  const inputTokens = results.reduce((sum, r) => sum + (r.inputTokens ?? 0), 0);
  const outputTokens = results.reduce((sum, r) => sum + (r.outputTokens ?? 0), 0);
  const estimated = estimateCostUsd(modelId, inputTokens, outputTokens);
  const used = creditUsed(creditsBefore, creditsAfter);
  console.log("\n| # | Started | Outcome | Status | Latency | In | Out |\n|---|---|---|---|---|---|---|");
  for (const r of results) {
    console.log(`| ${r.request} | ${(r.startedAtMs / 1000).toFixed(1)} s | ${r.outcome} | ${r.status ?? "—"} | ${r.latencyMs} ms | ${r.inputTokens ?? "—"} | ${r.outputTokens ?? "—"} |`);
  }
  const count = (keep: (r: BurstResult) => boolean) => results.filter(keep).length;
  console.log(
    `\nOK ${count((r) => r.outcome === "ok")}, 429 ${count((r) => r.status === 429)}, other errors ${count((r) => r.outcome !== "ok" && r.outcome !== "not_sent" && r.status !== 429)}, not sent ${count((r) => r.outcome === "not_sent")}.`,
  );
  console.log("Credits after:", creditsAfter);
  console.log(
    used
      ? `Credit used: $${used.byTotalUsed.toFixed(4)} by total used, $${used.byBalance.toFixed(4)} by balance.`
      : "Credit used: not known (getCredits() failed before or after).",
  );
  console.log(`Estimated cost from tokens: ${estimated === null ? "no list price" : `$${estimated.toFixed(4)}`} (${inputTokens} in, ${outputTokens} out).`);
  console.log(`Raw results: ${writeResults(`burst-${stamp()}`, { at: new Date().toISOString(), model: modelId, creditsBefore, creditsAfter, creditUsed: used, estimatedCostUsd: estimated, results })}`);
}

const { burst, pauseMs, rescore } = parseArgs(process.argv.slice(2));
const modelId = process.env.AI_MODEL || DEFAULT_MODEL_ID;
try {
  if (rescore !== null) {
    if (!rescore) throw new Error("--rescore needs the file of a saved run: npm run eval:ai -- --rescore eval-results/<timestamp>.json");
    console.log(rescoreReport(JSON.parse(readFileSync(rescore, "utf8"))));
  } else if (burst) await runBurst(modelId);
  else await runEval(modelId, pauseMs);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
