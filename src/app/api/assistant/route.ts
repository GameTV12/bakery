import { type NextRequest, NextResponse } from "next/server";
import { loadAssistantCatalog } from "@/assistant/catalog";
import { type Conversation, parseConversation } from "@/assistant/conversation";
import { answerMessage, type Card } from "@/assistant/engine";
import { MESSAGE_MAX } from "@/assistant/fields";
import { assistantTexts } from "@/assistant/texts";
import { CART_COOKIE, cartFromCookieValue } from "@/cart/cookie";
import { loadAvailabilityInput } from "@/db/availability";
import { localize } from "@/i18n/localized";
import { LOCALE_COOKIE, resolveLocale } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import { now, pragueDate } from "@/lib/clock";
import { ASSISTANT_LIMIT, clientIp, rateLimit } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";

// The model client gives up after 30 seconds, and the Customer must still get the reply.
export const maxDuration = 60;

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

/** Every JSON body of this route. The chat reads it (a type-only import). */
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

function reply(body: ChatAnswer, status = 200): NextResponse<ChatAnswer> {
  return NextResponse.json(body, { status });
}

// A Route Handler is a public endpoint: every field is checked before it is used.

/**
 * One message of the web chat. The body is JSON: `{ message, conversation }`, where `conversation` is the state
 * that the last answer gave (the browser holds it; it is checked here and an invalid one starts a new chat).
 * The order is fixed: the rate limit (429), then the body (400), then the engine. It answers 200 also when the
 * model is overloaded, and it never changes the cart: only the Customer's click on a card does.
 */
export async function POST(request: NextRequest): Promise<NextResponse<ChatAnswer>> {
  const { db, model } = getServices();
  if (!(await rateLimit(db, "assistant", clientIp(request.headers), ASSISTANT_LIMIT)).allowed) {
    return reply({ error: "rate_limited" }, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  const { message, conversation } = (body ?? {}) as { message?: unknown; conversation?: unknown };
  if (typeof message !== "string" || message.trim() === "" || message.length > MESSAGE_MAX) {
    return reply({ error: "bad_request" }, 400);
  }

  const locale = resolveLocale({
    cookie: request.cookies.get(LOCALE_COOKIE)?.value,
    acceptLanguage: request.headers.get("accept-language"),
  });
  const cart = await cartFromCookieValue(request.cookies.get(CART_COOKIE)?.value);
  const at = now();
  const [catalog, availability] = await Promise.all([loadAssistantCatalog(db), loadAvailabilityInput(db, at)]);

  const turn = await answerMessage(model, {
    text: message,
    locale,
    conversation: parseConversation(conversation),
    carts: cart.carts,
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
