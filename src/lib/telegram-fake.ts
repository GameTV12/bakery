/**
 * The fake Bot API client of tests and Playwright. It records every call, also the ones it refuses, and like the real
 * server it refuses with a 400 what breaks a limit of the Bot API or is not possible: a text, a caption, a callback
 * button or a toast that is too long, too many buttons, an empty button, a photo that is not a JPEG or PNG at an https
 * URL (or bytes that are not a PNG or JPEG, or over 10 MB), editing or deleting a message it never sent or that is gone,
 * editing a message that was sent with a reply keyboard (or with its removal), editing to the same content, a press
 * answered twice.
 * (The real Bot API has no age limit for editing; only a message older than 48 hours cannot be deleted, and the fake
 * refuses a delete of that kind only when a test makes it, with `failNext`.)
 * A refused call says why in `refusal`: a broken "limit" is a bug of the bot, so the bot's tests fail on it.
 */

import type { ContactKeyboard, InlineKeyboard, RemoveKeyboard, Telegram, TelegramMethod } from "./telegram";
import { TelegramError, wellFormed } from "./telegram";

export type FakeCall = {
  method: TelegramMethod;
  params: Record<string, unknown>;
  /** The id the server gave to the message that `sendMessage` or `sendPhoto` sent. */
  messageId?: number;
  /**
   * Set when the call was refused: "limit" (the call broke a rule of the Bot API: too long, too many buttons, a bad
   * address ...), "state" (it was possible once but not now: the message is gone, nothing changes, the press was
   * answered already) or "forced" (the test made it fail with `failNext`).
   */
  refusal?: "limit" | "state" | "forced";
};

export type FakeTelegram = Telegram & {
  /** Every call in order, also the refused ones. The params are copies. */
  calls: FakeCall[];
  /** The next call of the method is refused with this error (it is recorded all the same); `after` calls go through first. */
  failNext(method: TelegramMethod, error: TelegramError, after?: number): void;
  /** A message that is gone (deleted, or its chat history is): later edits and deletes of it are refused. */
  loseMessage(chatId: number, messageId: number): void;
  /** The next call of the method is recorded and then waits, before it does anything, until `release` is called. */
  holdNext(method: TelegramMethod): { release(): void };
  /** The files the chat has sent (the bytes of a voice clip), by the `file_id` that the update carries. */
  files: Map<string, Uint8Array>;
};

const TEXT_MAX = 4096;
const CAPTION_MAX = 1024;
const CALLBACK_DATA_MAX_BYTES = 64;
const TOAST_MAX = 200;
const BUTTONS_MAX = 100;
const PHOTO_BYTES_MAX = 10 * 1024 * 1024;

/** The bytes a PNG and a JPEG begin with. */
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_START = [0xff, 0xd8, 0xff];

/** `reply` is set for a message that was sent with a reply keyboard, or with its removal: Telegram never edits it. */
type Stored = { kind: "text" | "photo"; text: string; markup: string; reply: boolean };

/** The 400 of a refused call, with the kind of refusal it is (see `FakeCall.refusal`). */
class Refusal extends TelegramError {
  constructor(
    method: TelegramMethod,
    description: string,
    readonly kind: "limit" | "state",
    code = 400,
  ) {
    super(method, code, description);
  }
}

const refuse = (method: TelegramMethod, description: string): never => {
  throw new Refusal(method, description, "limit");
};

const refuseState = (method: TelegramMethod, description: string, code = 400): never => {
  throw new Refusal(method, description, "state", code);
};

/** Checks a reply keyboard, or its removal, like the server does. */
function checkReplyMarkup(method: TelegramMethod, markup: ContactKeyboard | RemoveKeyboard): void {
  if ("remove_keyboard" in markup) {
    if (markup.remove_keyboard !== true) refuse(method, "Bad Request: reply markup is invalid: remove_keyboard must be true");
    return;
  }
  const rows = Array.isArray(markup.keyboard) ? markup.keyboard : [];
  if (rows.length === 0 || rows.some((row) => !Array.isArray(row) || row.length === 0)) {
    refuse(method, "Bad Request: reply markup is invalid: the keyboard is empty");
  }
  for (const button of rows.flat()) {
    if (typeof button.text !== "string" || button.text === "") refuse(method, "Bad Request: keyboard button text is empty");
  }
}

/** Checks a keyboard like the server does and gives its canonical text, `""` for none. */
function checkKeyboard(method: TelegramMethod, markup: InlineKeyboard | undefined): string {
  const rows = markup?.inline_keyboard ?? [];
  if (rows.flat().length === 0) return "";
  if (rows.flat().length > BUTTONS_MAX) refuse(method, "Bad Request: REPLY_MARKUP_TOO_LONG");
  for (const button of rows.flat()) {
    if (typeof button.text !== "string" || button.text === "") refuse(method, "Bad Request: inline keyboard button text is empty");
    const bytes = typeof button.callback_data === "string" ? Buffer.byteLength(button.callback_data) : 0;
    if (bytes < 1 || bytes > CALLBACK_DATA_MAX_BYTES) refuse(method, "Bad Request: BUTTON_DATA_INVALID");
  }
  return JSON.stringify(rows);
}

/** A photo at an address: https, and a name that ends in a JPEG's or PNG's extension. */
function checkPhotoUrl(photo: string): void {
  let url: URL;
  try {
    url = new URL(photo);
  } catch {
    return refuse("sendPhoto", "Bad Request: wrong file identifier/HTTP URL specified");
  }
  if (url.protocol !== "https:") refuse("sendPhoto", "Bad Request: wrong file identifier/HTTP URL specified");
  if (!/\.(jpe?g|png)$/i.test(url.pathname)) refuse("sendPhoto", "Bad Request: wrong type of the web page content");
}

/** The bytes of an uploaded photo: a PNG or a JPEG of at most 10 MB. */
function checkPhotoBytes(photo: Uint8Array): void {
  if (photo.length > PHOTO_BYTES_MAX) refuse("sendPhoto", "Bad Request: file is too big");
  const begins = (start: number[]) => start.every((byte, i) => photo[i] === byte);
  if (!begins(PNG_START) && !begins(JPEG_START)) refuse("sendPhoto", "Bad Request: IMAGE_PROCESS_FAILED");
}

export function createFakeTelegram(): FakeTelegram {
  const calls: FakeCall[] = [];
  const messages = new Map<string, Stored>();
  const failures = new Map<TelegramMethod, { error: TelegramError; after: number }>();
  const holds = new Map<TelegramMethod, Promise<void>>();
  const answered = new Set<string>();
  const files = new Map<string, Uint8Array>();
  let lastMessageId = 0;

  const key = (chatId: number, messageId: number) => `${chatId}:${messageId}`;

  function store(method: TelegramMethod, chatId: number, value: Stored): { message_id: number } {
    if (!Number.isSafeInteger(chatId)) refuse(method, "Bad Request: chat not found");
    lastMessageId += 1;
    messages.set(key(chatId, lastMessageId), value);
    return { message_id: lastMessageId };
  }

  /**
   * Records the call, waits when it is held, fails when it is made to fail; then runs the checks and the effect. What
   * is recorded and checked is what the real client puts on the wire: a copy with its strings made well-formed.
   */
  async function run<P extends object, T>(method: TelegramMethod, params: P, effect: (wire: P) => T): Promise<T> {
    // The bytes of an upload are not JSON: they are carried over as they are (a copy).
    const bytes = Object.entries(params).filter(([, value]) => value instanceof Uint8Array);
    // (Not through JSON.stringify: it would write a 10 MB upload out as an object of 10 million keys.)
    const rest = Object.fromEntries(Object.entries(params).filter(([, value]) => !(value instanceof Uint8Array)));
    const wire = { ...(JSON.parse(JSON.stringify(rest, wellFormed)) as P), ...Object.fromEntries(bytes.map(([name, value]) => [name, new Uint8Array(value)])) };
    const call: FakeCall = { method, params: wire as Record<string, unknown> };
    calls.push(call);
    const held = holds.get(method);
    if (held) {
      holds.delete(method);
      await held;
    }
    const failure = failures.get(method);
    if (failure && failure.after > 0) failure.after -= 1;
    else if (failure) {
      failures.delete(method);
      call.refusal = "forced";
      throw failure.error;
    }
    let result: T;
    try {
      result = effect(wire);
    } catch (error) {
      if (error instanceof Refusal) call.refusal = error.kind;
      throw error;
    }
    if (typeof result === "object" && result !== null && "message_id" in result) call.messageId = Number(result.message_id);
    return result;
  }

  return {
    calls,
    files,

    failNext(method, error, after = 0) {
      failures.set(method, { error, after });
    },

    loseMessage(chatId, messageId) {
      messages.delete(key(chatId, messageId));
    },

    holdNext(method) {
      let release!: () => void;
      holds.set(method, new Promise<void>((resolve) => (release = resolve)));
      return { release };
    },

    sendMessage(params) {
      return run("sendMessage", params, (params) => {
        if (typeof params.text !== "string" || params.text === "") refuse("sendMessage", "Bad Request: message text is empty");
        if (params.text.length > TEXT_MAX) refuse("sendMessage", "Bad Request: message is too long");
        const reply = params.reply_markup !== undefined && !("inline_keyboard" in params.reply_markup);
        if (reply) checkReplyMarkup("sendMessage", params.reply_markup as ContactKeyboard | RemoveKeyboard);
        const markup = reply ? "" : checkKeyboard("sendMessage", params.reply_markup as InlineKeyboard | undefined);
        return store("sendMessage", params.chat_id, { kind: "text", text: params.text, markup, reply });
      });
    },

    sendPhoto(params) {
      return run("sendPhoto", params, (params) => {
        if (params.photo instanceof Uint8Array) checkPhotoBytes(params.photo);
        else checkPhotoUrl(params.photo);
        const caption = params.caption ?? "";
        if (caption.length > CAPTION_MAX) refuse("sendPhoto", "Bad Request: message caption is too long");
        const markup = checkKeyboard("sendPhoto", params.reply_markup);
        return store("sendPhoto", params.chat_id, { kind: "photo", text: caption, markup, reply: false });
      });
    },

    editMessageText(params) {
      return run("editMessageText", params, (params) => {
        const message = messages.get(key(params.chat_id, params.message_id));
        if (!message) return refuseState("editMessageText", "Bad Request: message to edit not found");
        if (message.reply) return refuseState("editMessageText", "Bad Request: message can't be edited");
        if (message.kind === "photo") return refuseState("editMessageText", "Bad Request: there is no text in the message to edit");
        if (typeof params.text !== "string" || params.text === "") refuse("editMessageText", "Bad Request: message text is empty");
        if (params.text.length > TEXT_MAX) refuse("editMessageText", "Bad Request: message is too long");
        const markup = checkKeyboard("editMessageText", params.reply_markup);
        if (message.text === params.text && message.markup === markup) {
          refuseState(
            "editMessageText",
            "Bad Request: message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message",
          );
        }
        messages.set(key(params.chat_id, params.message_id), { kind: "text", text: params.text, markup, reply: false });
        return true;
      });
    },

    editMessageReplyMarkup(params) {
      return run("editMessageReplyMarkup", params, (params) => {
        const slot = key(params.chat_id, params.message_id);
        const message = messages.get(slot);
        if (!message) return refuseState("editMessageReplyMarkup", "Bad Request: message to edit not found");
        if (message.reply) return refuseState("editMessageReplyMarkup", "Bad Request: message can't be edited");
        const markup = checkKeyboard("editMessageReplyMarkup", params.reply_markup);
        if (message.markup === markup) {
          refuseState(
            "editMessageReplyMarkup",
            "Bad Request: message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message",
          );
        }
        messages.set(slot, { ...message, markup });
        return true;
      });
    },

    deleteMessage(params) {
      return run("deleteMessage", params, (params) => {
        if (!messages.delete(key(params.chat_id, params.message_id))) refuseState("deleteMessage", "Bad Request: message to delete not found");
        return true;
      });
    },

    answerCallbackQuery(params) {
      return run("answerCallbackQuery", params, (params) => {
        if ((params.text ?? "").length > TOAST_MAX) refuse("answerCallbackQuery", "Bad Request: MESSAGE_TOO_LONG");
        if (answered.has(params.callback_query_id)) {
          refuseState("answerCallbackQuery", "Bad Request: query is too old and response timeout expired or query ID is invalid");
        }
        answered.add(params.callback_query_id);
        return true;
      });
    },

    sendChatAction(params) {
      return run("sendChatAction", params, (params) => {
        if (params.action !== "typing") refuse("sendChatAction", "Bad Request: wrong parameter action in request");
        return true;
      });
    },

    setWebhook(params) {
      return run("setWebhook", params, (params) => {
        if (!/^https:\/\/[^\s/]+/.test(params.url)) refuse("setWebhook", "Bad Request: bad webhook: HTTPS url must be provided for webhook");
        if (!/^[A-Za-z0-9_-]{1,256}$/.test(params.secret_token)) refuse("setWebhook", "Bad Request: secret token contains unallowed characters");
        return true;
      });
    },

    setMyCommands(params) {
      return run("setMyCommands", params, (params) => {
        if (params.commands.length === 0 || params.commands.length > 100) refuse("setMyCommands", "Bad Request: wrong number of commands");
        for (const { command, description } of params.commands) {
          if (!/^[a-z0-9_]{1,32}$/.test(command)) refuse("setMyCommands", "Bad Request: BOT_COMMAND_INVALID");
          if (description.length < 1 || description.length > 256) refuse("setMyCommands", "Bad Request: BOT_COMMAND_DESCRIPTION_INVALID");
        }
        if (params.language_code !== undefined && !/^([a-z]{2})?$/.test(params.language_code)) {
          refuse("setMyCommands", "Bad Request: language code is invalid");
        }
        return true;
      });
    },

    getFile(params) {
      return run("getFile", params, ({ file_id }) => {
        const bytes = files.get(file_id);
        if (!bytes) return refuseState("getFile", "Bad Request: wrong file_id or the file is temporarily unavailable");
        return { file_path: `voice/${file_id}.oga`, file_size: bytes.length };
      });
    },

    downloadFile(filePath, maxBytes) {
      return run("downloadFile", { file_path: filePath }, ({ file_path }) => {
        const id = /^voice\/(.+)\.oga$/.exec(file_path)?.[1];
        const bytes = id === undefined ? undefined : files.get(id);
        if (!bytes) return refuseState("downloadFile", "Not Found", 404);
        // Like the real client: a file over the cap rejects with code 0 (a state of the file, not a broken limit of the bot).
        if (bytes.length > maxBytes) return refuseState("downloadFile", "file too big", 0);
        return new Uint8Array(bytes);
      });
    },

    setChatMenuButton(params) {
      return run("setChatMenuButton", params, ({ menu_button: button }) => {
        if (typeof button.text !== "string" || button.text === "") refuse("setChatMenuButton", "Bad Request: menu button text is empty");
        if (typeof button.web_app?.url !== "string" || !/^https:\/\/[^\s/]+/.test(button.web_app.url)) {
          refuse("setChatMenuButton", "Bad Request: wrong HTTP URL specified: only https is allowed");
        }
        return true;
      });
    },
  };
}
