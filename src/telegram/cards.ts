/**
 * A Product's card in Telegram: a photo with a plain-text caption and one button, or the same as a text message. The
 * caption never exceeds Telegram's 1,024 characters: only the description is shortened.
 */

import type { ChatCard } from "@/assistant/present";
import { productJpegPath } from "@/db/photos";
import { publicUrl } from "@/lib/public-url";
import { shorten } from "@/lib/shorten";
import { type InlineButton, TelegramError } from "@/lib/telegram";
import type { Chat } from "./chat";
import { CAPTION_MAX, TEXT_MAX } from "./limits";
import { pressData } from "./press";
import { send } from "./send";
import type { BotTexts } from "./texts";

export type Card = {
  name: string;
  description: string;
  /** Formatted: "35 Kč". */
  price: string;
  /** The path of the Product's photo (a WebP of ours), or null. */
  photo: string | null;
  /** The line under the description: the phrase the card answers, or when the Product is ready. */
  line: string;
  button: InlineButton | null;
};

/**
 * The card's text: the name and price, the description, the line, and for a photo the "illustrative photo" label (it is
 * part of the page on the website, not of the image file). Only the description gives way to the limit.
 */
function cardText(texts: BotTexts, card: Card, { photo }: { photo: boolean }): string {
  const tail = [card.line, ...(photo ? [texts.photoLabel] : [])];
  const title = texts.product(card.name, card.price);
  const max = photo ? CAPTION_MAX : TEXT_MAX;
  const room = max - [title, ...tail].join("\n").length - 1;
  const description = card.description === "" || room < 1 ? [] : [shorten(card.description, room)];
  return [title, ...description, ...tail].join("\n");
}

/** The address Telegram fetches the photo from: the public address of the site and the JPEG copy of the photo. Null when either is missing. */
function photoUrl(photo: string | null): string | null {
  const jpeg = photo ? productJpegPath(photo) : null;
  return jpeg ? publicUrl(process.env.PRODUCTION_URL, jpeg) : null;
}

/** The card of one of the assistant's answers, with the button its action asks for. */
export function answerCard(texts: BotTexts, card: ChatCard): Card {
  const button = {
    add: { text: texts.add(card.quantity), callback_data: pressData.add(card.productId, card.quantity) },
    set: { text: texts.set(card.quantity), callback_data: pressData.set(card.productId, card.quantity) },
    remove: { text: texts.remove, callback_data: pressData.remove(card.productId) },
  }[card.action];
  return { name: card.name, description: card.description, price: card.price, photo: card.photo, line: texts.answers(card.phrase), button };
}

/**
 * Sends a card: a photo when there is one that Telegram can fetch, otherwise (no photo, no public address, or a photo that
 * Telegram refuses with a 400) the same card as a text message. A photo is never the reason a Product cannot be reserved.
 * Any other failure (blocked, 429, the network) is the caller's.
 */
export async function sendCard(chat: Chat, card: Card): Promise<void> {
  const keyboard = card.button ? { inline_keyboard: [[card.button]] } : undefined;
  const url = photoUrl(card.photo);
  if (url) {
    try {
      await chat.telegram.sendPhoto({ chat_id: chat.chatId, photo: url, caption: cardText(chat.texts, card, { photo: true }), reply_markup: keyboard });
      return;
    } catch (error) {
      if (!(error instanceof TelegramError && error.code === 400)) throw error;
    }
  }
  await send(chat, cardText(chat.texts, card, { photo: false }), keyboard);
}
