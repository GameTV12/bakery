import { describe, expect, it } from "vitest";
import { TelegramError } from "./telegram";
import { createFakeTelegram } from "./telegram-fake";

const button = (text: string, callback_data: string) => ({ text, callback_data });
const keyboard = (...buttons: ReturnType<typeof button>[]) => ({ inline_keyboard: [buttons] });
const refused = (promise: Promise<unknown>, description: string | RegExp) =>
  expect(promise).rejects.toMatchObject({ name: "TelegramError", code: 400, description: expect.stringMatching(description) });

describe("the fake Bot API client", () => {
  it("numbers the messages, records every call (also a refused one) and edits a message it sent", async () => {
    const fake = createFakeTelegram();

    const first = await fake.sendMessage({ chat_id: 1, text: "a" });
    const second = await fake.sendMessage({ chat_id: 1, text: "b" });
    await fake.editMessageText({ chat_id: 1, message_id: first.message_id, text: "c" });
    await fake.sendMessage({ chat_id: 1, text: "" }).catch(() => {});

    expect(second.message_id).toBe(first.message_id + 1);
    expect(fake.calls.map((c) => c.method)).toEqual(["sendMessage", "sendMessage", "editMessageText", "sendMessage"]);
    expect(fake.calls[3].params).toEqual({ chat_id: 1, text: "" });
  });

  it.each([
    ["an empty text", { chat_id: 1, text: "" }, /text is empty/],
    ["a text of 4,097 characters", { chat_id: 1, text: "x".repeat(4097) }, /too long/],
    ["a button without text", { chat_id: 1, text: "a", reply_markup: keyboard(button("", "x")) }, /text is empty/],
    ["callback data of 65 bytes", { chat_id: 1, text: "a", reply_markup: keyboard(button("a", "x".repeat(65))) }, /BUTTON_DATA_INVALID/],
    ["callback data of 33 two-byte characters", { chat_id: 1, text: "a", reply_markup: keyboard(button("a", "é".repeat(33))) }, /BUTTON_DATA_INVALID/],
    ["empty callback data", { chat_id: 1, text: "a", reply_markup: keyboard(button("a", "")) }, /BUTTON_DATA_INVALID/],
    [
      "101 buttons",
      { chat_id: 1, text: "a", reply_markup: { inline_keyboard: Array.from({ length: 101 }, (_, i) => [button("a", `b${i}`)]) } },
      /REPLY_MARKUP_TOO_LONG/,
    ],
  ])("refuses %s like the server", async (_name, params, description) => {
    await refused(createFakeTelegram().sendMessage(params), description);
  });

  it("takes what is exactly at the limits: 4,096 characters, 64 bytes of callback data, 100 buttons, 1,024 characters of a caption", async () => {
    const fake = createFakeTelegram();
    const hundred = { inline_keyboard: Array.from({ length: 100 }, (_, i) => [button("a", `b${i}`)]) };

    await fake.sendMessage({ chat_id: 1, text: "x".repeat(4096), reply_markup: hundred });
    await fake.sendMessage({ chat_id: 1, text: "a", reply_markup: keyboard(button("a", "x".repeat(64))) });
    await fake.sendPhoto({ chat_id: 1, photo: "https://bakery8.test/products/a.jpg", caption: "x".repeat(1024) });

    expect(fake.calls).toHaveLength(3);
  });

  it.each([
    ["a caption of 1,025 characters", { chat_id: 1, photo: "https://x.cz/a.jpg", caption: "x".repeat(1025) }, /caption is too long/],
    ["a WebP photo (the docs name no format, so only a JPEG is sure)", { chat_id: 1, photo: "https://x.cz/a.webp" }, /wrong type/],
    ["a photo at an address that is not https", { chat_id: 1, photo: "http://x.cz/a.jpg" }, /wrong file identifier/],
    ["a photo that is no address", { chat_id: 1, photo: "a.jpg" }, /wrong file identifier/],
  ])("refuses a photo with %s", async (_name, params, description) => {
    await refused(createFakeTelegram().sendPhoto(params), description);
  });

  it("refuses editing a message it never sent, one that is gone, a photo, and a change to what is there; and takes a real change", async () => {
    const fake = createFakeTelegram();
    const { message_id } = await fake.sendMessage({ chat_id: 1, text: "a", reply_markup: keyboard(button("x", "y")) });
    const photo = await fake.sendPhoto({ chat_id: 1, photo: "https://x.cz/a.jpg", caption: "c" });

    await refused(fake.editMessageText({ chat_id: 1, message_id: 999, text: "b" }), /message to edit not found/);
    await refused(fake.editMessageText({ chat_id: 2, message_id, text: "b" }), /message to edit not found/);
    await refused(fake.editMessageText({ chat_id: 1, message_id: photo.message_id, text: "b" }), /no text in the message/);
    await refused(fake.editMessageText({ chat_id: 1, message_id, text: "a", reply_markup: keyboard(button("x", "y")) }), /message is not modified/);
    await fake.editMessageText({ chat_id: 1, message_id, text: "a" }); // the same text, but the keyboard goes: a change
    await refused(fake.editMessageText({ chat_id: 1, message_id, text: "a", reply_markup: { inline_keyboard: [] } }), /message is not modified/);
    fake.loseMessage(1, message_id);
    await refused(fake.editMessageText({ chat_id: 1, message_id, text: "b" }), /message to edit not found/);
  });

  it("takes the buttons off a message with editMessageReplyMarkup (a photo too), and refuses a message that is not there and a change to what is there", async () => {
    const fake = createFakeTelegram();
    const { message_id } = await fake.sendMessage({ chat_id: 1, text: "a", reply_markup: keyboard(button("x", "y")) });
    const photo = await fake.sendPhoto({ chat_id: 1, photo: "https://x.cz/a.jpg", caption: "c", reply_markup: keyboard(button("x", "y")) });
    const none = { inline_keyboard: [] };

    await fake.editMessageReplyMarkup({ chat_id: 1, message_id, reply_markup: none });
    await fake.editMessageReplyMarkup({ chat_id: 1, message_id: photo.message_id, reply_markup: none });
    await refused(fake.editMessageReplyMarkup({ chat_id: 1, message_id, reply_markup: none }), /message is not modified/);
    await refused(fake.editMessageReplyMarkup({ chat_id: 1, message_id: 999, reply_markup: none }), /message to edit not found/);
    await refused(fake.editMessageReplyMarkup({ chat_id: 2, message_id, reply_markup: none }), /message to edit not found/);
    // The text stayed: only the keyboard went, so editing to the same text and no keyboard is no change.
    await refused(fake.editMessageText({ chat_id: 1, message_id, text: "a" }), /message is not modified/);
  });

  it("deletes a message with deleteMessage, refuses a message that is not there, and then edits of it", async () => {
    const fake = createFakeTelegram();
    const { message_id } = await fake.sendMessage({ chat_id: 1, text: "a" });

    await fake.deleteMessage({ chat_id: 1, message_id });
    await refused(fake.deleteMessage({ chat_id: 1, message_id }), /message to delete not found/);
    await refused(fake.deleteMessage({ chat_id: 1, message_id: 999 }), /message to delete not found/);
    await refused(fake.editMessageText({ chat_id: 1, message_id, text: "b" }), /message to edit not found/);
  });

  it("says why it refused a call: a broken limit, a state that is gone, or a failure the test asked for", async () => {
    const fake = createFakeTelegram();
    const { message_id } = await fake.sendMessage({ chat_id: 1, text: "a" });
    fake.failNext("sendChatAction", new TelegramError("sendChatAction", 500, "Internal"));

    await fake.sendMessage({ chat_id: 1, text: "x".repeat(4097) }).catch(() => {});
    await fake.editMessageText({ chat_id: 1, message_id, text: "a" }).catch(() => {});
    await fake.sendChatAction({ chat_id: 1, action: "typing" }).catch(() => {});

    expect(fake.calls.map((c) => c.refusal)).toEqual([undefined, "limit", "state", "forced"]);
  });

  it("refuses a toast of 201 characters, and a press that is answered twice", async () => {
    const fake = createFakeTelegram();

    await refused(fake.answerCallbackQuery({ callback_query_id: "q1", text: "x".repeat(201) }), /MESSAGE_TOO_LONG/);
    await fake.answerCallbackQuery({ callback_query_id: "q1", text: "x".repeat(200) });
    await refused(fake.answerCallbackQuery({ callback_query_id: "q1" }), /query is too old/);
  });

  it("records what the real client would put on the wire: a lone surrogate is already a replacement character", async () => {
    const fake = createFakeTelegram();

    await fake.sendMessage({ chat_id: 1, text: "a\ud83d" });

    expect(fake.calls[0].params.text).toBe("a�");
  });

  it("refuses the next call of a method on request, once, and records it", async () => {
    const fake = createFakeTelegram();
    fake.failNext("sendMessage", new TelegramError("sendMessage", 403, "Forbidden: bot was blocked by the user"));

    await expect(fake.sendMessage({ chat_id: 1, text: "a" })).rejects.toMatchObject({ code: 403 });
    await fake.sendMessage({ chat_id: 1, text: "a" });

    expect(fake.calls).toHaveLength(2);
  });

  it("holds the next call of a method open after recording it, until it is released", async () => {
    const fake = createFakeTelegram();
    const hold = fake.holdNext("sendMessage");

    let done = false;
    const sending = fake.sendMessage({ chat_id: 1, text: "a" }).then(() => (done = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect([fake.calls.length, done]).toEqual([1, false]);

    hold.release();
    await sending;
    expect(done).toBe(true);
  });

  it("checks the webhook and the commands like the server: the secret characters, https, the command name and the language", async () => {
    const fake = createFakeTelegram();

    await fake.setWebhook({ url: "https://x.cz/hook", secret_token: "ab_-12", allowed_updates: ["message"] });
    await fake.setMyCommands({ commands: [{ command: "menu", description: "d" }], language_code: "" });
    await refused(fake.setWebhook({ url: "http://x.cz/hook", secret_token: "ab", allowed_updates: [] }), /HTTPS/);
    await refused(fake.setWebhook({ url: "https://x.cz/hook", secret_token: "a b", allowed_updates: [] }), /secret token/);
    await refused(fake.setWebhook({ url: "https://x.cz/hook", secret_token: "", allowed_updates: [] }), /secret token/);
    await refused(fake.setMyCommands({ commands: [{ command: "Menu", description: "d" }] }), /BOT_COMMAND_INVALID/);
    await refused(fake.setMyCommands({ commands: [{ command: "menu", description: "" }] }), /DESCRIPTION_INVALID/);
    await refused(fake.setMyCommands({ commands: [{ command: "menu", description: "d" }], language_code: "eng" }), /language code/);
  });
});
