/**
 * What a channel shows of a turn: the reply, the notices as sentences, the cards with their texts in the channel's
 * language and the question. The web chat (src/assistant/chat.ts) and the Telegram bot both use it, so the two
 * cannot drift apart. Pure.
 */

import { localize } from "@/i18n/localized";
import type { Locale } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import type { Conversation } from "./conversation";
import type { Card, Turn } from "./engine";
import { assistantTexts } from "./texts";

/** A card as a channel shows it: the texts are in the channel's language and the price is formatted. */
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

export type Presented = {
  kind: Turn["kind"];
  reply: string;
  /** The notices of the turn, as sentences. */
  notes: string[];
  cards: ChatCard[];
  question: { text: string; options: string[] } | null;
  conversation: Conversation;
};

/**
 * The notes are in the language of the Customer's message (`turn.locale`); the cards are in the channel's `locale`.
 * `today` is the Prague date the notes' days are written relative to.
 */
export function presentTurn(turn: Turn, locale: Locale, today: string): Presented {
  const texts = assistantTexts(turn.locale, today);
  return {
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
  };
}
