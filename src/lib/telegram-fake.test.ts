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

  describe("a photo that is uploaded", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const sized = (size: number) => {
      const bytes = new Uint8Array(size);
      bytes.set(png);
      return bytes;
    };

    it("is recorded with its bytes as they are, and takes a PNG or a JPEG of up to 10 MB", async () => {
      const fake = createFakeTelegram();

      await fake.sendPhoto({ chat_id: 1, photo: png, caption: "c" });
      await fake.sendPhoto({ chat_id: 1, photo: jpeg });
      await fake.sendPhoto({ chat_id: 1, photo: sized(10 * 1024 * 1024) });

      expect(fake.calls).toHaveLength(3);
      expect(fake.calls[0].params.photo).toBeInstanceOf(Uint8Array);
      expect(fake.calls[0].params.photo).toEqual(png);
      expect(fake.calls[0].params.caption).toBe("c");
    });

    it.each([
      ["bytes that are no image", new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]), /IMAGE_PROCESS_FAILED/],
      ["no bytes at all", new Uint8Array(), /IMAGE_PROCESS_FAILED/],
      ["a GIF", new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0]), /IMAGE_PROCESS_FAILED/],
      ["a file over 10 MB", sized(10 * 1024 * 1024 + 1), /file is too big/],
    ])("refuses %s", async (_name, photo, description) => {
      await refused(createFakeTelegram().sendPhoto({ chat_id: 1, photo }), description);
    });

    it("checks its caption and its keyboard like a photo at an address", async () => {
      const fake = createFakeTelegram();

      await refused(fake.sendPhoto({ chat_id: 1, photo: png, caption: "x".repeat(1025) }), /caption is too long/);
      await refused(fake.sendPhoto({ chat_id: 1, photo: png, reply_markup: keyboard(button("a", "x".repeat(65))) }), /BUTTON_DATA_INVALID/);
    });
  });

  describe("a reply keyboard", () => {
    const share = (text = "Sdílet") => ({ keyboard: [[{ text, request_contact: true as const }]], resize_keyboard: true, one_time_keyboard: true });

    it.each([
      ["a button without text", share("")],
      ["no rows", { keyboard: [] }],
      ["an empty row", { keyboard: [[]] }],
    ])("refuses %s like the server", async (_name, markup) => {
      await refused(createFakeTelegram().sendMessage({ chat_id: 1, text: "a", reply_markup: markup }), /keyboard|text is empty/);
    });

    it("takes a contact button, and the removal of the keyboard", async () => {
      const fake = createFakeTelegram();

      await fake.sendMessage({ chat_id: 1, text: "a", reply_markup: share() });
      await fake.sendMessage({ chat_id: 1, text: "b", reply_markup: { remove_keyboard: true } });

      expect(fake.calls[0].params.reply_markup).toEqual(share());
      expect(fake.calls.map((c) => c.refusal)).toEqual([undefined, undefined]);
    });

    it("cannot be edited afterwards, like Telegram: the message that carries it, also one that removed a keyboard, stays as it is", async () => {
      const fake = createFakeTelegram();
      const asked = await fake.sendMessage({ chat_id: 1, text: "a", reply_markup: share() });
      const removed = await fake.sendMessage({ chat_id: 1, text: "b", reply_markup: { remove_keyboard: true } });
      const plain = await fake.sendMessage({ chat_id: 1, text: "c" });

      await refused(fake.editMessageText({ chat_id: 1, message_id: asked.message_id, text: "x" }), /message can't be edited/);
      await refused(fake.editMessageText({ chat_id: 1, message_id: removed.message_id, text: "x" }), /message can't be edited/);
      await refused(fake.editMessageReplyMarkup({ chat_id: 1, message_id: asked.message_id, reply_markup: { inline_keyboard: [] } }), /message can't be edited/);
      await fake.editMessageText({ chat_id: 1, message_id: plain.message_id, text: "x" });
      expect(fake.calls.filter((c) => c.refusal === "state")).toHaveLength(3);
    });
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

  it("lets the given number of calls of the method through before it refuses one", async () => {
    const fake = createFakeTelegram();
    fake.failNext("sendMessage", new TelegramError("sendMessage", 500, "Internal"), 1);

    await fake.sendMessage({ chat_id: 1, text: "a" });
    await expect(fake.sendMessage({ chat_id: 1, text: "b" })).rejects.toMatchObject({ code: 500 });
    await fake.sendMessage({ chat_id: 1, text: "c" });

    expect(fake.calls.map((c) => c.refusal)).toEqual([undefined, "forced", undefined]);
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

  it("checks the menu button like the server: a text, and an https address", async () => {
    const fake = createFakeTelegram();
    const button = (text: string, url: string) => ({ menu_button: { type: "web_app" as const, text, web_app: { url } } });

    await fake.setChatMenuButton(button("Bakery8", "https://x.cz/"));
    await refused(fake.setChatMenuButton(button("", "https://x.cz/")), /text/);
    await refused(fake.setChatMenuButton(button("Bakery8", "http://x.cz/")), /URL/);
    await refused(fake.setChatMenuButton(button("Bakery8", "x.cz")), /URL/);
    await refused(fake.setChatMenuButton(button("Bakery8", "")), /URL/);
    expect(fake.calls.map((call) => call.refusal)).toEqual([undefined, "limit", "limit", "limit", "limit"]);
  });

  describe("files", () => {
    it("tells the path and the size of a file it has, and gives its bytes for that path", async () => {
      const fake = createFakeTelegram();
      fake.files.set("voice1", new Uint8Array([1, 2, 3]));

      const found = await fake.getFile({ file_id: "voice1" });
      const bytes = await fake.downloadFile(found.file_path!, 10);

      expect(found.file_size).toBe(3);
      expect(bytes).toEqual(new Uint8Array([1, 2, 3]));
      expect(fake.calls.map((c) => [c.method, c.params])).toEqual([
        ["getFile", { file_id: "voice1" }],
        ["downloadFile", { file_path: found.file_path }],
      ]);
    });

    it("refuses a file id it does not know with a 400, and a path it never gave with a 404, both as a state", async () => {
      const fake = createFakeTelegram();

      await refused(fake.getFile({ file_id: "nope" }), /wrong file_id/);
      await expect(fake.downloadFile("voice/nope.oga", 10)).rejects.toMatchObject({ name: "TelegramError", method: "downloadFile", code: 404 });
      expect(fake.calls.map((c) => c.refusal)).toEqual(["state", "state"]);
    });

    it("rejects a file over the cap it is given, like the real client, as a state of the file and not as a broken limit", async () => {
      const fake = createFakeTelegram();
      fake.files.set("big", new Uint8Array(11));
      fake.files.set("exact", new Uint8Array(10));
      const big = await fake.getFile({ file_id: "big" });
      const exact = await fake.getFile({ file_id: "exact" });

      await expect(fake.downloadFile(big.file_path!, 10)).rejects.toMatchObject({ name: "TelegramError", method: "downloadFile", code: 0, description: "file too big" });
      expect(await fake.downloadFile(exact.file_path!, 10)).toHaveLength(10);
      expect(fake.calls.map((c) => c.refusal)).toEqual([undefined, undefined, "state", undefined]);
    });

    it("fails the next download on request, like any other call", async () => {
      const fake = createFakeTelegram();
      fake.files.set("v", new Uint8Array([1]));
      const { file_path } = await fake.getFile({ file_id: "v" });
      fake.failNext("downloadFile", new TelegramError("downloadFile", 0, "network error"));

      await expect(fake.downloadFile(file_path!, 10)).rejects.toMatchObject({ code: 0 });
      expect(await fake.downloadFile(file_path!, 10)).toEqual(new Uint8Array([1]));
    });
  });
});
