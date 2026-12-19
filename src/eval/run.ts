/**
 * Runs one case of the Golden Set through the assistant's engine (`scripts/ai-eval.mts` loops over the cases). The
 * model is a parameter, so a test drives it with the fake one. Nothing here reads the environment or calls a real model.
 */

import type { Queryable } from "@/db/client";
import { loadAvailabilityInput } from "@/db/availability";
import { products } from "@/db/schema";
import { loadAssistantCatalog, type AssistantProduct } from "@/assistant/catalog";
import { emptyConversation } from "@/assistant/conversation";
import { answerMessage, type Notice, type Turn } from "@/assistant/engine";
import { localize } from "@/i18n/localized";
import { type AvailabilityInput, isBookable } from "@/lib/availability";
import type { Cart } from "@/lib/cart";
import type { Model } from "@/lib/model";
import type { Answer, AnswerNotice } from "./checks";
import type { EvalCase } from "./cases";
import type { RunError } from "./score";

/** What the engine needs besides the model: the catalog, the availability at the fixed instant, and the slug of each Product. */
export type EvalWorld = { catalog: AssistantProduct[]; availability: AvailabilityInput; slugById: Map<number, string> };

export async function loadEvalWorld(db: Queryable, at: Date): Promise<EvalWorld> {
  const catalog = await loadAssistantCatalog(db);
  const availability = await loadAvailabilityInput(db, at);
  const slugById = new Map((await db.select({ id: products.id, slug: products.slug }).from(products)).map((p) => [p.id, p.slug]));
  return { catalog, availability, slugById };
}

/** The Gateway refused the key or the team (401 or 403): nothing else in this run can work. */
export class GatewayRefused extends Error {
  constructor(readonly status: number) {
    super(
      `The AI Gateway refused the request (HTTP ${status}). The Vercel team needs a card on file for the free credits ` +
        `(it is not charged, and never buy credits), or set AI_GATEWAY_API_KEY in .env.local. Nothing was run.`,
    );
  }
}

/** One look through the SDK's wrappers (a RetryError keeps the last error, others a cause) for a status and a timeout. */
function inspect(error: unknown): { status: number | null; timeout: boolean } {
  const seen = new Set<unknown>();
  let status: number | null = null;
  let timeout = false;
  for (let e: unknown = error; e && typeof e === "object" && !seen.has(e); ) {
    seen.add(e);
    const { statusCode, lastError, cause, name } = e as { statusCode?: unknown; lastError?: unknown; cause?: unknown; name?: unknown };
    if (status === null && typeof statusCode === "number") status = statusCode;
    // The AI SDK replaces a 401 of the Gateway with a plain error of this name and no status.
    if (status === null && name === "GatewayAuthenticationError") status = 401;
    if (name === "TimeoutError" || name === "AbortError") timeout = true;
    e = lastError ?? cause;
  }
  return { status, timeout };
}

/** The HTTP status of a failed model call, or null. */
export const statusOf = (error: unknown): number | null => inspect(error).status;

function classify(failure: unknown): RunError {
  const { status, timeout } = inspect(failure);
  return status === 429 ? "rate_limited" : timeout ? "timeout" : "other";
}

const noticeOf = (notice: Notice, slugOf: (id: number) => string): AnswerNotice => {
  switch (notice.kind) {
    case "unavailable":
      return { kind: "unavailable", slug: slugOf(notice.product.id), next: notice.next };
    case "too_many":
      return { kind: "too_many", phrases: notice.phrases };
    default:
      return { kind: notice.kind, phrase: notice.phrase };
  }
};

/** A turn as the scoring sees it: plain data, Products by their slug and Categories by their Czech name. */
export function answerOf(turn: Turn, slugById: Map<number, string>): Answer {
  const slugOf = (id: number) => slugById.get(id) ?? `#${id}`;
  return {
    kind: turn.kind,
    language: turn.language,
    locale: turn.locale,
    cards: turn.cards.map((card) => ({
      slug: slugOf(card.product.id),
      category: localize(card.product.category, "cs"),
      quantity: card.quantity,
      action: card.action,
      phrase: card.phrase,
    })),
    notices: turn.notices.map((notice) => noticeOf(notice, slugOf)),
    question: turn.question,
    reply: turn.reply,
  };
}

/** The case's Cart as the engine takes it. A pickup that is not bookable would silently count as not chosen, so it is an error. */
function cartsOf(evalCase: EvalCase, world: EvalWorld): Cart[] {
  if (!evalCase.cart) return [];
  const idOf = new Map([...world.slugById].map(([id, slug]) => [slug, id]));
  const lines = evalCase.cart.lines.map(({ slug, quantity }) => {
    const productId = idOf.get(slug);
    if (productId === undefined) throw new Error(`Case ${evalCase.id}: its Cart has "${slug}", which is not a Product of the demo catalog.`);
    return { productId, quantity };
  });
  const { pickup } = evalCase.cart;
  if (!isBookable(world.availability, pickup)) {
    throw new Error(`Case ${evalCase.id}: its pickup ${pickup.date} ${pickup.time} is not bookable at the fixed instant, so the engine would count it as not chosen.`);
  }
  return [{ lines, pickup }];
}

/** Each message has this long to be answered. */
export const MESSAGE_TIMEOUT_MS = 60_000;

export type RunOptions = {
  timeoutMs?: number;
  /** Awaited before every message: the script waits here, so the free tier's rate limit is not hit. */
  pause?: () => Promise<void>;
};

/**
 * Runs the messages of a case in turn from an empty conversation, with the case's Cart and pickup, in Czech, and
 * keeps the answer to each. It stops at the first message that fails: an overloaded turn (rate-limited on a 429, a
 * timeout, or other) or one that takes longer than the limit. Throws `GatewayRefused` on a 401 or 403.
 */
export async function runCase(model: Model, evalCase: EvalCase, world: EvalWorld, options: RunOptions = {}): Promise<{ answers: Answer[]; error: RunError | null }> {
  const { timeoutMs = MESSAGE_TIMEOUT_MS, pause } = options;
  const carts = cartsOf(evalCase, world);
  // The engine turns a failed call into an "overloaded" turn and drops the error: keep it, to tell a 429 from a refusal.
  let failure: unknown = null;
  const watched: Model = {
    async generate(call) {
      try {
        return await model.generate(call);
      } catch (error) {
        failure = error;
        throw error;
      }
    },
  };

  const answers: Answer[] = [];
  let conversation = emptyConversation();
  for (const text of evalCase.messages) {
    await pause?.();
    failure = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => resolve("timeout"), timeoutMs);
    });
    const turn = await Promise.race([answerMessage(watched, { text, locale: "cs", conversation, carts, catalog: world.catalog, availability: world.availability }), limit]);
    clearTimeout(timer);
    if (turn === "timeout") return { answers, error: "timeout" };

    const status = statusOf(failure);
    if (status === 401 || status === 403) throw new GatewayRefused(status);
    answers.push(answerOf(turn, world.slugById));
    if (turn.kind === "overloaded") return { answers, error: classify(failure) };
    conversation = turn.conversation;
  }
  return { answers, error: null };
}
