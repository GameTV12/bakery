/** The calls the bot makes to Telegram, with what to do when one is refused. */

import { shorten } from "@/lib/shorten";
import { type InlineKeyboard, type ReplyMarkup, type Telegram, TelegramError } from "@/lib/telegram";
import type { Chat } from "./chat";
import { TOAST_MAX } from "./limits";
import { reason } from "./log";

/** Answers the press: with a toast, or without. Gives the toast to the client once, and remembers it did. */
export type Answer = (toast?: string) => Promise<void>;

/** A message with the text shown as it is: no markup is ever parsed. */
export async function send(chat: Chat, text: string, markup?: ReplyMarkup): Promise<number> {
  const { message_id } = await chat.telegram.sendMessage({ chat_id: chat.chatId, text, reply_markup: markup });
  return message_id;
}

/**
 * Shows a text in a message that exists already, and gives the id of the message that carries it. When that message
 * cannot be edited any more (it is gone: the Bot API has no age limit for editing) a new one is sent. Editing to what it says already is no
 * error. Any other failure (blocked, 429, the network) is the caller's.
 */
export async function showMessage(chat: Chat, messageId: number | null, text: string, keyboard?: InlineKeyboard): Promise<number> {
  if (messageId !== null) {
    try {
      await chat.telegram.editMessageText({
        chat_id: chat.chatId,
        message_id: messageId,
        text,
        reply_markup: keyboard ?? { inline_keyboard: [] },
      });
      return messageId;
    } catch (error) {
      if (!(error instanceof TelegramError) || error.code !== 400) throw error;
      if (/message is not modified/i.test(error.description)) return messageId;
    }
  }
  return send(chat, text, keyboard);
}

/**
 * Deletes a message that has been replaced. Best effort. Telegram cannot delete a message older than 48 hours (editing
 * has no age limit): then its buttons are taken away, so that the chat has only one message that can be pressed. A
 * failure of that too (the message is gone) is ignored.
 */
export async function deleteQuietly(chat: Chat, messageId: number): Promise<void> {
  try {
    await chat.telegram.deleteMessage({ chat_id: chat.chatId, message_id: messageId });
  } catch {
    // The old message stays in the chat's history when its buttons cannot be taken away either; nothing depends on it.
    await removeButtons(chat, messageId);
  }
}

/** Takes the buttons off a message. Best effort: a message that is gone, or has none, changes nothing. */
export async function removeButtons(chat: Chat, messageId: number): Promise<void> {
  try {
    await chat.telegram.editMessageReplyMarkup({ chat_id: chat.chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } });
  } catch {
    // The message keeps its buttons; pressing one again is answered by the service.
  }
}

/** Answers a press (every press is answered, or the client shows a progress bar). A failure, say a press that is too old, is only logged. */
export async function answerPress(telegram: Telegram, callbackId: string, toast?: string): Promise<void> {
  try {
    await telegram.answerCallbackQuery({ callback_query_id: callbackId, text: toast === undefined ? undefined : shorten(toast, TOAST_MAX) });
  } catch (error) {
    console.error(`telegram: a press could not be answered: ${reason(error)}`);
  }
}

/**
 * Tells the Customer that something went wrong, after a failure of the handling. Best effort: its own failure is
 * swallowed, and a Customer who has blocked the bot (a 403) is not written to.
 */
export async function tellFailure(chat: Chat, error: unknown): Promise<void> {
  if (error instanceof TelegramError && error.code === 403) return;
  try {
    await send(chat, chat.texts.failed);
  } catch {
    // Nothing more can be done.
  }
}
