/**
 * The language model: one question, one answer in a shape we check. The real client goes through the
 * Vercel AI Gateway; the fake one serves Playwright and tests. Both reject when the model cannot answer
 * as asked, so the caller decides what to do without an answer (e.g. leave the translations missing).
 */

import type { LanguageModel } from "ai";
import type { z } from "zod";

export type ModelMessage = { role: "user" | "assistant"; content: string };

export type ModelCall<T> = {
  /** What is asked for, e.g. "product_texts": the provider gets it as the schema's name, a fake picks its answer by it. */
  name: string;
  /** Ours, never text from outside. */
  instructions: string;
  /** Text from outside always comes here, as messages of its own. */
  messages: ModelMessage[];
  /** Flat, every property required. */
  schema: z.ZodType<T>;
};

export type Model = {
  /** Rejects when the model fails, takes too long, or answers with something the schema does not accept. */
  generate<T>(call: ModelCall<T>): Promise<T>;
};

/** Cheap and good enough for translations; `AI_MODEL` overrides it. */
export const DEFAULT_MODEL_ID = "openai/gpt-4.1-mini";

const DEFAULT_TIMEOUT_MS = 30_000;
/** The longest answer, in tokens. Real answers stay under about 1,500; a looping model stops here, not at the timeout. */
const MAX_OUTPUT_TOKENS = 4096;

/** What one call to the model cost. It never has the text of the call: only the name, the numbers and the outcome. */
export type ModelCallLog = {
  /** The call's `name`, e.g. "assistant_answer". */
  name: string;
  /** The model ID. */
  model: string;
  /** Null: the provider gave none, or the call failed. */
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  outcome: "ok" | "failed";
};

/** Told after every call. It may be async (a write to the database); a failing one never changes the call. */
export type OnCall = (log: ModelCallLog) => void | Promise<void>;

type Tokens = Pick<ModelCallLog, "inputTokens" | "outputTokens">;

/**
 * The one place that times a call and reports it, for the real and the fake model alike: `run` gives the
 * answer and the tokens, or throws. Exactly one log is reported, and then the call resolves or rejects as `run` did.
 */
async function timedAndLogged<T>(name: string, model: string, onCall: OnCall | undefined, run: () => Promise<{ answer: T } & Tokens>): Promise<T> {
  const started = performance.now();
  let outcome: ModelCallLog["outcome"] = "ok";
  let tokens: Tokens = { inputTokens: null, outputTokens: null };
  try {
    const { answer, ...used } = await run();
    tokens = used;
    return answer;
  } catch (error) {
    outcome = "failed";
    throw error;
  } finally {
    try {
      await onCall?.({ name, model, ...tokens, latencyMs: Math.round(performance.now() - started), outcome });
    } catch (error) {
      // Only the message, never the text of the call. The call itself goes on as if nothing had happened.
      console.error(`model: the call log failed: ${error instanceof Error ? error.message : "unknown error"}`);
    }
  }
}

/**
 * Calls a model through the AI SDK. `model` is a model ID such as "openai/gpt-4.1-mini", which the SDK
 * sends through the Vercel AI Gateway (`AI_GATEWAY_API_KEY`), or a ready model object (tests).
 */
export function createGatewayModel({
  model,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxRetries = 1,
  onCall,
}: {
  model: LanguageModel;
  timeoutMs?: number;
  /** Retries of a failed request before the call fails; the burst test of the eval (ticket 12) sets 0 to see every 429. */
  maxRetries?: number;
  onCall?: OnCall;
}): Model {
  const modelId = typeof model === "string" ? model : model.modelId;
  return {
    generate(call) {
      return timedAndLogged(call.name, modelId, onCall, async () => {
        // Loaded here, not at the top: every page imports the services, and only a model call needs the SDK.
        const { generateText, Output } = await import("ai");
        const result = await generateText({
          model,
          instructions: call.instructions,
          messages: call.messages,
          output: Output.object({ schema: call.schema, name: call.name }),
          maxRetries,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          temperature: 0,
          timeout: timeoutMs,
        });
        return { answer: result.output, inputTokens: result.usage.inputTokens ?? null, outputTokens: result.usage.outputTokens ?? null };
      });
    },
  };
}

export type FakeModel = Model & { /** Every call, in order, also the ones it could not answer. */ calls: ModelCall<unknown>[] };

/** The fake's token count: 4 characters make a token, rounded up. Deterministic, so a test can state it. */
const estimateTokens = (chars: number) => Math.ceil(chars / 4);

/**
 * A model that answers from a table: for each call name a function that gets the call and gives the
 * answer. Like the real one it checks the answer with the schema and rejects when there is none. Its model ID
 * is "fake" and its tokens are estimated from the length of the text.
 */
export function createFakeModel(
  answers: Record<string, (call: ModelCall<unknown>) => unknown> = {},
  { onCall }: { onCall?: OnCall } = {},
): FakeModel {
  const calls: ModelCall<unknown>[] = [];
  return {
    calls,
    generate(call) {
      calls.push(call);
      return timedAndLogged(call.name, "fake", onCall, async () => {
        const answer = answers[call.name];
        if (!answer) throw new Error(`The fake model has no answer for "${call.name}"`);
        const value = call.schema.parse(await answer(call));
        const textIn = call.instructions.length + call.messages.reduce((sum, message) => sum + message.content.length, 0);
        return { answer: value, inputTokens: estimateTokens(textIn), outputTokens: estimateTokens(JSON.stringify(value).length) };
      });
    },
  };
}
