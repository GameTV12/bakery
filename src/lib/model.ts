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

/**
 * Calls a model through the AI SDK. `model` is a model ID such as "openai/gpt-4.1-mini", which the SDK
 * sends through the Vercel AI Gateway (`AI_GATEWAY_API_KEY`), or a ready model object (tests).
 */
export function createGatewayModel({ model, timeoutMs = DEFAULT_TIMEOUT_MS }: { model: LanguageModel; timeoutMs?: number }): Model {
  return {
    async generate(call) {
      // Loaded here, not at the top: every page imports the services, and only a model call needs the SDK.
      const { generateText, Output } = await import("ai");
      const result = await generateText({
        model,
        instructions: call.instructions,
        messages: call.messages,
        output: Output.object({ schema: call.schema, name: call.name }),
        maxRetries: 1,
        timeout: timeoutMs,
      });
      return result.output;
    },
  };
}

export type FakeModel = Model & { /** Every call, in order, also the ones it could not answer. */ calls: ModelCall<unknown>[] };

/**
 * A model that answers from a table: for each call name a function that gets the call and gives the
 * answer. Like the real one it checks the answer with the schema and rejects when there is none.
 */
export function createFakeModel(answers: Record<string, (call: ModelCall<unknown>) => unknown> = {}): FakeModel {
  const calls: ModelCall<unknown>[] = [];
  return {
    calls,
    async generate(call) {
      calls.push(call);
      const answer = answers[call.name];
      if (!answer) throw new Error(`The fake model has no answer for "${call.name}"`);
      return call.schema.parse(await answer(call));
    },
  };
}
