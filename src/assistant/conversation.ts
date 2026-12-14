import { z } from "zod";
import { MAX_QUANTITY, MIN_QUANTITY } from "@/lib/cart";
import type { ModelMessage } from "@/lib/model";
import {
  DESCRIPTION_MAX,
  FAILED_ATTEMPTS_LIMIT,
  MESSAGES_KEPT,
  OPEN_REQUESTS_MAX,
  PHRASE_MAX,
  PRODUCTS_PER_MESSAGE_MAX,
  REJECTED_MAX,
  REPLY_MAX,
} from "./fields";

/** What the Customer still wants: one Product they described and have not settled. */
export type OpenRequest = {
  /** The number the model knows it by. */
  id: number;
  /** The Customer's words for it, shown on its cards. */
  phrase: string;
  /** Everything known about it: the first description with every refinement. */
  description: string;
  quantity: number;
  /** The Products on the cards of the last reply to it. */
  shown: number[];
  /** Products the Customer refused: never shown for it again. */
  rejected: number[];
};

export type Conversation = {
  /** Oldest first, at most 10. */
  requests: OpenRequest[];
  /** The last 4, oldest first. */
  messages: ModelMessage[];
  /** The Products of the last reply's cards in order: "the first one". */
  lastCards: number[];
  /** In a row, 0 to 3. */
  failedAttempts: number;
};

export function emptyConversation(): Conversation {
  return { requests: [], messages: [], lastCards: [], failedAttempts: 0 };
}

const productId = z.number().int().positive().safe();
// The state comes back from the browser, so every list and text has a bound.
export const conversationSchema = z.object({
  requests: z
    .array(
      z.object({
        id: z.number().int().positive().safe(),
        phrase: z.string().max(PHRASE_MAX),
        description: z.string().max(DESCRIPTION_MAX),
        quantity: z.number().int().min(MIN_QUANTITY).max(MAX_QUANTITY),
        shown: z.array(productId).max(PRODUCTS_PER_MESSAGE_MAX),
        rejected: z.array(productId).max(REJECTED_MAX),
      }),
    )
    .max(OPEN_REQUESTS_MAX),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(REPLY_MAX) }))
    .max(MESSAGES_KEPT),
  lastCards: z.array(productId).max(PRODUCTS_PER_MESSAGE_MAX),
  failedAttempts: z.number().int().min(0).max(FAILED_ATTEMPTS_LIMIT),
});

/** Reads a state that comes back from outside. Anything that is not a valid state gives an empty one. */
export function parseConversation(raw: unknown): Conversation {
  const parsed = conversationSchema.safeParse(raw);
  return parsed.success ? parsed.data : emptyConversation();
}
