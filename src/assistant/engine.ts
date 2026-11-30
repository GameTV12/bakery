/**
 * The assistant's engine, one for every channel (the web chat and Staff phone entry today, Telegram later).
 * It is pure apart from the model call: the channel loads the catalog, the availability and the carts,
 * and shows the result. The engine never writes a cart: its answer has cards, notices and a question, and
 * only the Customer's click on a card changes the cart. It also has no input for a name or a phone.
 */

import { pragueDate } from "@/lib/clock";
import { oneLine } from "@/catalog/fields";
import { localize } from "@/i18n/localized";
import { type Locale, toLocale } from "@/i18n/locale";
import { type AvailabilityInput, earliestPickup, isBookable, type Pickup, runFor } from "@/lib/availability";
import type { Cart } from "@/lib/cart";
import type { Model } from "@/lib/model";
import type { AssistantProduct } from "./catalog";
import type { Conversation } from "./conversation";
import {
  FAILED_ATTEMPTS_LIMIT,
  MESSAGE_MAX,
  MESSAGES_KEPT,
  OPTION_MAX,
  QUESTION_MAX,
  REPLY_MAX,
} from "./fields";
import { interpretAnswer, type RoomFor } from "./interpret";
import { maskPersonalData } from "./privacy";
import { buildAssistantCall } from "./prompt";
import { assistantTexts } from "./texts";

export type Card = {
  product: AssistantProduct;
  /** The Customer's words this card answers ("koláč s mákem"). */
  phrase: string;
  /** 1 to 100. */
  quantity: number;
  /** "+" adds the pieces, "set" changes the line that is in the cart, "remove" takes it out. */
  action: "add" | "set" | "remove";
};

/** Something the server knows better than the model's reply. */
export type Notice =
  | { kind: "not_found"; phrase: string }
  /** There are matches, but the Customer has refused all of them. */
  | { kind: "no_more"; phrase: string }
  | { kind: "unavailable"; product: AssistantProduct; quantity: number; left: number; next: Pickup | null }
  | { kind: "too_many"; phrases: string[] };

export type Turn = {
  /** "overloaded": the model could not answer; the menu and the cart still work. */
  kind: "answer" | "overloaded";
  reply: string;
  cards: Card[];
  notices: Notice[];
  question: { text: string; options: string[] } | null;
  /** The language of the app's own sentences (notices, the default question): the Customer's, or the page's. */
  locale: Locale;
  conversation: Conversation;
};

export type AssistantInput = {
  /** What the Customer wrote. */
  text: string;
  /** The page's language: the app's sentences use it when the Customer's language is none of ours. */
  locale: Locale;
  conversation: Conversation;
  /** The Customer's carts. "+" puts Products into the first one. The engine only reads them. */
  carts: Cart[];
  catalog: AssistantProduct[];
  availability: AvailabilityInput;
};

/** A question of the model has 2 to 4 options. */
const OPTIONS_MIN = 2;
const OPTIONS_MAX = 4;
/** The default question lists at most this many categories. */
const CATEGORIES_MAX = 6;

/** What can be had at a pickup (or, with none chosen, at some pickup in the next 14 days). */
function roomIn(availability: AvailabilityInput): RoomFor {
  return (productId, quantity, pickup) => {
    // A chosen pickup that is not bookable any more counts as not chosen.
    const chosen = pickup && isBookable(availability, pickup) ? pickup : null;
    const next = earliestPickup(availability, [{ productId, quantity }], chosen ?? undefined);
    return {
      fits: chosen ? next?.date === chosen.date && next.time === chosen.time : next !== null,
      left: chosen ? (runFor(availability, productId, chosen)?.available ?? 0) : 0,
      next,
    };
  };
}

/** The language the Customer wrote in as a UI language (Slovak reads Czech), or the page's when it is none of ours. */
function languageOf(language: string, page: Locale): Locale {
  return toLocale(language.trim()) ?? page;
}

/** What the assistant remembers of its turn: the reply and, when it asked, a second line with the question and its options. */
function rememberedReply(reply: string, question: Turn["question"]): string {
  const asked = question ? `${question.text} (${question.options.join(" / ")})` : "";
  return [reply, asked].filter((part) => part !== "").join("\n").slice(0, REPLY_MAX);
}

/** The question of the model when it is usable: a text and 2 to 4 short, distinct one-line options. */
function modelQuestion(question: string | null, options: string[]): Turn["question"] {
  const text = oneLine(question ?? "");
  const usable = [...new Set(options.map(oneLine).filter((option) => option !== "" && option.length <= OPTION_MAX))];
  const fits = text !== "" && text.length <= QUESTION_MAX && usable.length >= OPTIONS_MIN && usable.length <= OPTIONS_MAX;
  return fits ? { text, options: usable } : null;
}

/** The default question: the bakery's categories as buttons. */
function defaultQuestion(catalog: AssistantProduct[], locale: Locale, today: string): NonNullable<Turn["question"]> {
  const categories = [...new Set(catalog.map((p) => localize(p.category, locale)))];
  return { text: assistantTexts(locale, today).question, options: categories.slice(0, CATEGORIES_MAX) };
}

/**
 * Answers one message of a Customer. When the model cannot answer (throws, takes too long, answers with
 * something the schema does not accept) the turn is "overloaded" with the fixed sentence and the conversation
 * as it came in.
 */
export async function answerMessage(model: Model, input: AssistantInput): Promise<Turn> {
  const { availability, conversation } = input;
  const today = pragueDate(availability.now);
  const overloaded = (): Turn => ({
    kind: "overloaded",
    reply: assistantTexts(input.locale, today).overloaded,
    cards: [],
    notices: [],
    question: null,
    locale: input.locale,
    conversation,
  });

  const text = maskPersonalData(input.text.trim()).slice(0, MESSAGE_MAX);
  const room = roomIn(availability);
  // "+" puts Products into the first cart, so its chosen pickup limits what the model is told is available.
  const firstPickup = input.carts[0]?.pickup ?? null;

  let answer;
  try {
    answer = await model.generate(
      buildAssistantCall({
        text,
        catalog: input.catalog,
        conversation,
        cart: input.carts.flatMap((cart) => cart.lines),
        notAvailable: input.catalog.filter((p) => !room(p.id, 1, firstPickup).fits).map((p) => p.id),
      }),
    );
  } catch (error) {
    // Only the error's message, never the Customer's text.
    console.error(`assistant: the model failed: ${error instanceof Error ? error.message : "unknown error"}`);
    return overloaded();
  }

  const result = interpretAnswer(answer, { text, catalog: input.catalog, carts: input.carts, requests: conversation.requests, room });
  const reply = answer.reply.trim().slice(0, REPLY_MAX);
  const locale = languageOf(answer.language, input.locale);

  // Failed attempts, in a row. Only searches count; a message without one leaves the counter alone.
  const failedNow = (result.refusedShown ? 1 : 0) + (result.missed.length > 0 ? 1 : 0);
  let { failedAttempts } = conversation;
  let requests = result.requests;
  let question: Turn["question"] = null;
  if (result.searched) {
    if (failedNow === 0) failedAttempts = 0;
    else if (failedAttempts >= FAILED_ATTEMPTS_LIMIT && result.missed.length > 0) {
      // The question has been asked and it did not help: say so honestly and start over.
      requests = requests.filter((r) => !result.missed.includes(r.id));
      failedAttempts = 0;
    } else {
      failedAttempts = Math.min(FAILED_ATTEMPTS_LIMIT, failedAttempts + failedNow);
      if (failedAttempts >= FAILED_ATTEMPTS_LIMIT) {
        question = modelQuestion(answer.question, answer.options) ?? defaultQuestion(input.catalog, locale, today);
      }
    }
  }

  // A turn with nothing to show is invalid output.
  if (reply === "" && result.cards.length === 0 && result.notices.length === 0 && !question) {
    console.error("assistant: the model failed: the answer was empty");
    return overloaded();
  }

  const messages = [
    ...conversation.messages,
    { role: "user" as const, content: text },
    { role: "assistant" as const, content: rememberedReply(reply, question) },
  ]
    .filter((message) => message.content !== "")
    .slice(-MESSAGES_KEPT);
  return {
    kind: "answer",
    reply,
    cards: result.cards,
    notices: result.notices,
    question,
    locale,
    conversation: {
      requests,
      messages,
      // The Customer sees a new list only when a card of a search is among the cards: "the first one" means that list.
      lastCards: result.searchCard ? result.cards.map((card) => card.product.id) : conversation.lastCards,
      failedAttempts,
    },
  };
}
