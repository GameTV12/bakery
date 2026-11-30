/**
 * The Telegram Bot API: only the methods the bot needs, with the Bot API's own parameter names. The real client
 * posts JSON to api.telegram.org; the fake one (`telegram-fake.ts`) serves tests and Playwright. Both reject with a
 * `TelegramError` when Telegram refuses.
 *
 * The bot's token is part of every URL, so neither the URL nor the token may ever be in an error message or a log.
 */

export type InlineButton = { text: string; callback_data: string };
/** Inline keyboards with callback buttons are the only keyboards the bot uses. One array is one row. */
export type InlineKeyboard = { inline_keyboard: InlineButton[][] };

export type Telegram = {
  /** 1 to 4096 characters. */
  sendMessage(params: { chat_id: number; text: string; reply_markup?: InlineKeyboard }): Promise<{ message_id: number }>;
  /** `photo` is a public URL (a JPEG: the docs name no image format for it), the caption has 0 to 1024 characters. */
  sendPhoto(params: { chat_id: number; photo: string; caption?: string; reply_markup?: InlineKeyboard }): Promise<{ message_id: number }>;
  /** Without `reply_markup` the keyboard goes; an empty `inline_keyboard` says so too. */
  editMessageText(params: { chat_id: number; message_id: number; text: string; reply_markup?: InlineKeyboard }): Promise<unknown>;
  /** Changes only the keyboard of a message; an empty `inline_keyboard` takes the buttons away. */
  editMessageReplyMarkup(params: { chat_id: number; message_id: number; reply_markup: InlineKeyboard }): Promise<unknown>;
  /** Deletes a message: the cart message that has been replaced. A message older than 48 hours cannot be deleted. */
  deleteMessage(params: { chat_id: number; message_id: number }): Promise<unknown>;
  /** Every press must be answered, or the client shows a progress bar. `text` is a toast of 0 to 200 characters. */
  answerCallbackQuery(params: { callback_query_id: string; text?: string }): Promise<unknown>;
  sendChatAction(params: { chat_id: number; action: "typing" }): Promise<unknown>;
  /** `secret_token` is 1 to 256 characters of A-Z a-z 0-9 _ -; Telegram sends it back in `X-Telegram-Bot-Api-Secret-Token`. */
  setWebhook(params: { url: string; secret_token: string; allowed_updates: string[] }): Promise<unknown>;
  /** `language_code` is two letters; without it the list is for everyone who has no list of their own. */
  setMyCommands(params: { commands: { command: string; description: string }[]; language_code?: string }): Promise<unknown>;
};

export type TelegramMethod = keyof Telegram;

/** What Telegram answered, or why there was no answer (code 0: the network, 5xx without a body: that status). */
export class TelegramError extends Error {
  readonly method: string;
  readonly code: number;
  readonly description: string;

  constructor(method: string, code: number, description: string) {
    super(`${method}: ${code} ${description}`);
    this.name = "TelegramError";
    this.method = method;
    this.code = code;
    this.description = description;
  }
}

const API = "https://api.telegram.org";
const TIMEOUT_MS = 10_000;
/** A 429 that asks for a longer wait than this is not waited for: the call rejects. */
const RETRY_AFTER_MAX_S = 10;

/** Telegram refuses a whole message that has a lone surrogate in it, and the assistant's limits can cut an emoji in two. */
export function wellFormed(_key: string, value: unknown): unknown {
  return typeof value === "string" ? value.toWellFormed() : value;
}

type BotAnswer = { ok?: boolean; result?: unknown; description?: string; error_code?: number; parameters?: { retry_after?: number } };

/**
 * The client of one bot. Without a token every call rejects and nothing is sent. A 429 that asks for 10 seconds or
 * less is waited for and tried once more; any other refusal rejects at once.
 */
export function createTelegram(
  { token }: { token: string | undefined },
  fetchFn: typeof fetch = (...args) => fetch(...args),
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Telegram {
  async function call(method: TelegramMethod, params: object): Promise<unknown> {
    if (!token) throw new TelegramError(method, 0, "no bot token");
    const hide = (text: string) => text.replaceAll(token, "<token>");

    for (let attempt = 0; ; attempt++) {
      let response: Response;
      try {
        response = await fetchFn(`${API}/bot${token}/${method}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(params, wellFormed),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        // Not the error itself: its message may name the URL.
        throw new TelegramError(method, 0, error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network error");
      }

      let body: BotAnswer;
      try {
        body = (await response.json()) as BotAnswer;
      } catch {
        throw new TelegramError(method, response.status, "the answer is not JSON");
      }
      if (body?.ok === true) return body.result;

      const description = hide(typeof body?.description === "string" ? body.description : "no description");
      const retryAfter = body?.parameters?.retry_after;
      const code = typeof body?.error_code === "number" ? body.error_code : response.status;
      if (code === 429 && typeof retryAfter === "number" && retryAfter <= RETRY_AFTER_MAX_S && attempt === 0) {
        await sleep(retryAfter * 1000);
        continue;
      }
      throw new TelegramError(method, code, description);
    }
  }

  return {
    sendMessage: (params) => call("sendMessage", params) as Promise<{ message_id: number }>,
    sendPhoto: (params) => call("sendPhoto", params) as Promise<{ message_id: number }>,
    editMessageText: (params) => call("editMessageText", params),
    editMessageReplyMarkup: (params) => call("editMessageReplyMarkup", params),
    deleteMessage: (params) => call("deleteMessage", params),
    answerCallbackQuery: (params) => call("answerCallbackQuery", params),
    sendChatAction: (params) => call("sendChatAction", params),
    setWebhook: (params) => call("setWebhook", params),
    setMyCommands: (params) => call("setMyCommands", params),
  };
}
