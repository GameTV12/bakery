/**
 * One message of an assistant chat over HTTP, for the two chats that use it: the website's (POST /api/assistant, the
 * Customer's cart) and Staff phone entry (POST /api/staff/assistant, the Reservation being typed in). The routes
 * differ in who may call them, which bucket of the rate limit they use, the language and the carts the cards are
 * checked against; the rest is here, so the two cannot drift apart.
 */

import { type NextRequest, NextResponse } from "next/server";
import { loadAvailabilityInput } from "@/db/availability";
import { keepUnmetRequests } from "@/insights/unmet";
import type { Locale } from "@/i18n/locale";
import type { Cart } from "@/lib/cart";
import { now, pragueDate } from "@/lib/clock";
import { ASSISTANT_LIMIT, clientIp, rateLimit } from "@/lib/rate-limit";
import { readJsonCapped } from "@/lib/body";
import { isNotSameOrigin } from "@/lib/same-origin";
import { getServices } from "@/lib/services";
import { loadAssistantCatalog } from "./catalog";
import { parseConversation } from "./conversation";
import { answerMessage } from "./engine";
import { MESSAGE_MAX } from "./fields";
import { type Presented, presentTurn } from "./present";

/** The most that a chat message's JSON body may be: the message is at most 500 characters, a conversation a few KB. */
const BODY_MAX_BYTES = 64 * 1024;

/**
 * Every JSON body of the chat routes except the 401 of Staff's `unauthorized()`, which the chat reads by its status.
 * The chat imports the type only.
 */
export type ChatAnswer = Presented | { error: "forbidden" | "rate_limited" | "too_large" | "bad_request" };

type ChatOptions = {
  /** The rate limit's bucket: every chat counts its own messages. */
  bucket: string;
  /** The language of the cards. The notes follow the language of the message. */
  locale: Locale;
  /** The carts the cards are checked against, from the parsed JSON body of the request. "+" goes into the first one. */
  carts: (body: Record<string, unknown>) => Cart[] | Promise<Cart[]>;
};

function reply(body: ChatAnswer, status = 200): NextResponse<ChatAnswer> {
  return NextResponse.json(body, { status });
}

// A Route Handler is a public endpoint: every field is checked before it is used.

/**
 * Answers one message. The body is JSON: `{ message, conversation }` (and whatever `carts` reads), where `conversation` is
 * the state that the last answer gave (the browser holds it; it is checked here and an invalid one starts a new chat).
 * The order is fixed: the origin (403: a browser that says the request comes from another site, before anything is
 * counted), the rate limit (429), the size of the body (413: content-length first, then the bytes), the body (400), then
 * the engine. It answers 200 also when the model is
 * overloaded, and it never changes a cart: only a click on a card does.
 */
export async function answerChat(request: NextRequest, options: ChatOptions): Promise<NextResponse<ChatAnswer>> {
  // Any other site can make its visitors' browsers send a "simple" request (text/plain, no preflight) and spend our model credit.
  if (isNotSameOrigin(request)) return reply({ error: "forbidden" }, 403);

  const { db, model } = getServices();
  if (!(await rateLimit(db, options.bucket, clientIp(request.headers), ASSISTANT_LIMIT)).allowed) {
    return reply({ error: "rate_limited" }, 429);
  }

  const read = await readJsonCapped(request, BODY_MAX_BYTES);
  if (read.kind === "too_large") return reply({ error: "too_large" }, 413);
  if (read.kind === "invalid") return reply({ error: "bad_request" }, 400);
  const body = (read.json ?? {}) as Record<string, unknown>;
  const { message, conversation } = body;
  if (typeof message !== "string" || message.trim() === "" || message.length > MESSAGE_MAX) {
    return reply({ error: "bad_request" }, 400);
  }

  const { locale } = options;
  const carts = await options.carts(body);
  const at = now();
  const [catalog, availability] = await Promise.all([loadAssistantCatalog(db), loadAvailabilityInput(db, at)]);

  const turn = await answerMessage(model, {
    text: message,
    locale,
    conversation: parseConversation(conversation),
    carts,
    catalog,
    availability,
  });

  // After the turn is known and before it is sent: a miss is stored, the chat never fails because of it.
  await keepUnmetRequests(db, turn.unmet);

  return reply(presentTurn(turn, locale, pragueDate(at)));
}
