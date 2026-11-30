/**
 * One message of an assistant chat, for the two chats that exist: the website's (POST /api/assistant, the
 * Customer's cart) and Staff phone entry (POST /api/staff/assistant, the Reservation being typed in). The routes
 * differ in who may call them, which bucket of the rate limit they use, the language and the carts the cards are
 * checked against; the rest is here, so the two cannot drift apart.
 */

import { type NextRequest, NextResponse } from "next/server";
import { loadAvailabilityInput } from "@/db/availability";
import { localize } from "@/i18n/localized";
import type { Locale } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import type { Cart } from "@/lib/cart";
import { now, pragueDate } from "@/lib/clock";
import { ASSISTANT_LIMIT, clientIp, rateLimit } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { loadAssistantCatalog } from "./catalog";
import { type Conversation, parseConversation } from "./conversation";
import { answerMessage, type Card } from "./engine";
import { MESSAGE_MAX } from "./fields";
import { assistantTexts } from "./texts";

/** A card as the chat shows it: the texts are in the page's language and the price is formatted. */
export type ChatCard = {
  productId: number;
  name: string;
  description: string;
  price: string;
  photo: string | null;
  phrase: string;
  quantity: number;
  action: Card["action"];
};

/**
 * Every JSON body of the chat routes except the 401 of Staff's `unauthorized()`, which the chat reads by its status.
 * The chat imports the type only.
 */
export type ChatAnswer =
  | {
      kind: "answer" | "overloaded";
      reply: string;
      /** The notices of the turn, as sentences. */
      notes: string[];
      cards: ChatCard[];
      question: { text: string; options: string[] } | null;
      conversation: Conversation;
    }
  | { error: "rate_limited" | "bad_request" };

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
 * The order is fixed: the rate limit (429), then the body (400), then the engine. It answers 200 also when the model is
 * overloaded, and it never changes a cart: only a click on a card does.
 */
export async function answerChat(request: NextRequest, options: ChatOptions): Promise<NextResponse<ChatAnswer>> {
  const { db, model } = getServices();
  if (!(await rateLimit(db, options.bucket, clientIp(request.headers), ASSISTANT_LIMIT)).allowed) {
    return reply({ error: "rate_limited" }, 429);
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  const body = (json ?? {}) as Record<string, unknown>;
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

  // The notes are in the language of the Customer's message; the cards in the page's.
  const texts = assistantTexts(turn.locale, pragueDate(at));
  return reply({
    kind: turn.kind,
    reply: turn.reply,
    notes: turn.notices.map((notice) => texts.notice(notice)),
    cards: turn.cards.map((card) => ({
      productId: card.product.id,
      name: localize(card.product.name, locale),
      description: localize(card.product.description, locale),
      price: formatPrice(card.product.priceMinor, locale),
      photo: card.product.photo,
      phrase: card.phrase,
      quantity: card.quantity,
      action: card.action,
    })),
    question: turn.question,
    conversation: turn.conversation,
  });
}
