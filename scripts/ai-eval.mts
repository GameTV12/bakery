import { mkdirSync, writeFileSync } from "node:fs";
import { gateway } from "ai";
import { closeDb, getDb } from "../src/db/client";
import { loadAvailabilityInput } from "../src/db/availability";
import { products } from "../src/db/schema";
import { seedDemo } from "../src/db/seed";
import { loadAssistantCatalog } from "../src/assistant/catalog";
import { emptyConversation } from "../src/assistant/conversation";
import { answerMessage, type Turn } from "../src/assistant/engine";
import { buildAssistantCall } from "../src/assistant/prompt";
import { EVAL_CASES } from "../src/eval/cases";
import { type CallSpend, type EvalRow, type Failure, formatMarkdown, scoreCase, summarize } from "../src/eval/score";
import { estimateCostUsd } from "../src/insights/usage";
import { setNow } from "../src/lib/clock";
import { createGatewayModel, type Model } from "../src/lib/model";
import { E2E_FIXED_NOW, EVAL_DATABASE_URL, ensureDatabase, migrateDatabase, resetDatabase } from "../tests/support/database";

// Run through `npm run eval:ai` (the set) or `npm run eval:ai -- --burst [model]` (the free-tier limits).
// It calls real models through the Vercel AI Gateway and spends credit, so it is not part of `npm test` or CI.
// It never touches the app's database: it seeds the demo into its own, EVAL_DATABASE_URL (default: the Docker test
// server's bakery_eval_test, see `npm run test:db`), with the clock fixed at the e2e instant.
// Options: --models a,b  the models to compare;  --pause-ms N  the pause before every request of the set (default 13000:
// the free tier allows 5 requests per minute per model, so 429s would lower the accuracy);  --burst [model]  send 10
// real-size requests, one every 6 seconds.

const DEFAULT_MODELS = ["openai/gpt-4.1-mini", "google/gemini-2.5-flash-lite", "alibaba/qwen3.7-flash"];
const BURST_REQUESTS = 10;
const BURST_GAP_MS = 6_000;
const DEFAULT_PAUSE_MS = 13_000;

/** The Gateway refused the key or the team (401 or 403): nothing else in this run can work. */
class GatewayRefused extends Error {
  constructor(readonly status: number) {
    super(
      `The AI Gateway refused the request (HTTP ${status}). The Vercel team needs a card on file for the free credits ` +
        `(it is not charged, and never buy credits), or set AI_GATEWAY_API_KEY in .env.local. Nothing was run.`,
    );
  }
}

/** The HTTP status of a failed model call, looking through the SDK's wrappers (a RetryError keeps the last error). */
function statusOf(error: unknown): number | null {
  const seen = new Set<unknown>();
  for (let e: unknown = error; e && typeof e === "object" && !seen.has(e); ) {
    seen.add(e);
    const { statusCode, lastError, cause, name } = e as { statusCode?: unknown; lastError?: unknown; cause?: unknown; name?: unknown };
    if (typeof statusCode === "number") return statusCode;
    // The AI SDK replaces a 401 of the Gateway with a plain error of this name and no status.
    if (name === "GatewayAuthenticationError") return 401;
    e = lastError ?? cause;
  }
  return null;
}

const refusal = (error: unknown): GatewayRefused | null => {
  const status = statusOf(error);
  return status === 401 || status === 403 ? new GatewayRefused(status) : null;
};

function parseArgs(argv: string[]): { models: string[]; burst: string | null; pauseMs: number } {
  /** undefined: the flag is absent; null: present without a value. */
  const valueOf = (flag: string): string | null | undefined => {
    const at = argv.indexOf(flag);
    if (at < 0) return undefined;
    const next = argv[at + 1];
    return next && !next.startsWith("--") ? next : null;
  };
  const modelsArg = valueOf("--models");
  const models = modelsArg ? modelsArg.split(",").map((m) => m.trim()).filter(Boolean) : DEFAULT_MODELS;
  const burstArg = valueOf("--burst");
  const burst = burstArg === undefined ? null : (burstArg ?? models[0]);
  const pauseArg = valueOf("--pause-ms");
  const pauseMs = pauseArg && Number.isFinite(Number(pauseArg)) && Number(pauseArg) >= 0 ? Number(pauseArg) : DEFAULT_PAUSE_MS;
  return { models, burst, pauseMs };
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
  const catalog = await loadAssistantCatalog(db);
  const availability = await loadAvailabilityInput(db, new Date(E2E_FIXED_NOW));
  const slugById = new Map((await db.select({ id: products.id, slug: products.slug }).from(products)).map((p) => [p.id, p.slug]));
  return { catalog, availability, slugById };
}

async function runEval(models: string[], pauseMs: number): Promise<void> {
  const { catalog, availability, slugById } = await prepare();
  const rows: EvalRow[] = [];
  /** For the raw JSON only: what the engine answered in the last turn of each case, to debug a row by hand. */
  const answers: { caseId: string; model: string; kind: string; reply: string; cards: { slug: string; phrase: string }[]; notices: string[] }[] = [];
  let first = true;

  for (const modelId of models) {
    for (const evalCase of EVAL_CASES) {
      const spent: CallSpend & { calls: number } = { calls: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 };
      let failure: unknown = null;
      const real = createGatewayModel({
        model: modelId,
        onCall: (log) => {
          spent.calls += 1;
          spent.inputTokens = (spent.inputTokens ?? 0) + (log.inputTokens ?? 0);
          spent.outputTokens = (spent.outputTokens ?? 0) + (log.outputTokens ?? 0);
          spent.latencyMs += log.latencyMs;
        },
      });
      // The engine turns a failed call into an "overloaded" turn and drops the error: keep it, to tell a refusal and a 429.
      const model: Model = {
        async generate(call) {
          try {
            return await real.generate(call);
          } catch (error) {
            failure = error;
            throw error;
          }
        },
      };

      let conversation = emptyConversation();
      let last: Turn | null = null;
      for (const text of evalCase.messages) {
        // A pause before every request: the free tier allows 5 requests per minute per model, and a 429 would lower the accuracy.
        if (!first) await sleep(pauseMs);
        first = false;
        failure = null;
        last = await answerMessage(model, { text, locale: "cs", conversation, carts: [], catalog, availability });
        conversation = last.conversation;
        const refused = refusal(failure);
        if (refused) throw refused;
      }
      if (!last) continue;

      const cards = last.cards.map((card) => ({ slug: slugById.get(card.product.id) ?? `#${card.product.id}`, phrase: card.phrase }));
      const hits = scoreCase(evalCase.expected, { kind: last.kind, cards, notices: last.notices });
      const failed: Failure | null = last.kind === "overloaded" ? (statusOf(failure) === 429 ? "rate_limited" : "other") : null;
      rows.push({ caseId: evalCase.id, model: modelId, language: evalCase.language, hits, ...spent, failure: failed });
      answers.push({ caseId: evalCase.id, model: modelId, kind: last.kind, reply: last.reply, cards, notices: last.notices.map((notice) => notice.kind) });
      const mark = hits.every((hit) => hit.top1) ? "top-1" : hits.some((hit) => hit.top4) ? "top-4" : "miss";
      console.log(`${modelId}  ${evalCase.id}  ${mark}  ${spent.latencyMs} ms${failed ? `  (${failed})` : ""}`);
    }
  }

  const summary = summarize(rows);
  console.log(`\n${formatMarkdown(summary)}`);
  console.log(`Raw rows: ${writeResults(stamp(), { at: new Date().toISOString(), models, pauseMs, rows, answers, summary })}`);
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

const { models, burst, pauseMs } = parseArgs(process.argv.slice(2));
try {
  if (burst) await runBurst(burst);
  else await runEval(models, pauseMs);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
