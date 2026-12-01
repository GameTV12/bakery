/** The chat a handler answers: the language of the person's Telegram, and the bot's texts in it. */

import type { Database } from "@/db/client";
import { DEFAULT_LOCALE, type Locale, toLocale } from "@/i18n/locale";
import { now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";
import type { Telegram } from "@/lib/telegram";
import type { CardPayments } from "@/payments/stripe";
import { type BotTexts, botTexts } from "./texts";

/** Everything a handler needs about the chat it answers. */
export type Chat = { db: Database; telegram: Telegram; card: CardPayments; chatId: number; locale: Locale; texts: BotTexts };

/** The language of a person's Telegram: Czech for Slovak and for any language we have no texts in. */
function localeOf(language: string | undefined): Locale {
  return toLocale(language ?? "") ?? DEFAULT_LOCALE;
}

/** The bot's own texts in the language of a person's Telegram. */
export function textsFor(language: string | undefined): BotTexts {
  return botTexts(localeOf(language), pragueDate(now()));
}

/** The chat of an update, in the language of the person's Telegram. The bot's own texts follow it. */
export function openChat(chatId: number, language: string | undefined): Chat {
  const { db, telegram, card } = getServices();
  return { db, telegram, card, chatId, locale: localeOf(language), texts: textsFor(language) };
}
