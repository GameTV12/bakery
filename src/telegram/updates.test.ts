import { describe, expect, it } from "vitest";
import { answer, scripted } from "../../tests/support/assistant";
import { jana, recorded, setUpBot, shown, textFrom, toasts, webhook } from "../../tests/support/telegram";

const bot = setUpBot();

const TEXT_ONLY = "Rozumím jen textu a hlasovým zprávám. Napište nebo namluvte mi prosím, co byste si dali.";

describe("everything else that arrives", () => {
  it.each(["photo", "sticker"])("answers a %s message with the sentence that the bot understands text only", async (name) => {
    const model = bot.useModel(scripted(answer()));

    const response = await webhook(recorded(name));

    expect(response.status).toBe(200);
    expect(shown(bot.telegram)).toEqual([{ kind: "message", text: TEXT_ONLY, buttons: [] }]);
    expect(model.calls).toEqual([]);
  });

  it("does not answer a shared contact with the text-only sentence: it is the end of the way to a Reservation", async () => {
    const model = bot.useModel(scripted(answer()));

    expect((await webhook(recorded("contact"))).status).toBe(200);

    expect(shown(bot.telegram)).toEqual([{ kind: "message", text: "🛒 Košík je prázdný.", buttons: [] }]);
    expect(model.calls).toEqual([]);
  });

  it.each([
    ["checklist", { title: "Nákup", tasks: [] }],
    ["paid_media", { star_count: 5, paid_media: [] }],
  ])("answers a message with a %s with the sentence that the bot understands text only", async (key, value) => {
    const update = recorded("text", (u) => {
      delete u.message.text;
      u.message[key] = value;
    });

    expect((await webhook(update)).status).toBe(200);

    expect(shown(bot.telegram)).toEqual([{ kind: "message", text: TEXT_ONLY, buttons: [] }]);
  });

  it.each([
    ["a service message (a pinned message)", recorded("pinned")],
    ["a message in a group", recorded("group")],
    ["an edited message", recorded("edited")],
    ["a post in a channel", recorded("channel-post")],
    ["a message from a bot", recorded("from-bot")],
    ["a message without a sender", recorded("text", (u) => delete u.message.from)],
    ["a message of only spaces", textFrom("   \n ")],
    ["a button pressed in a group", recorded("press", (u) => (u.callback_query.message.chat.type = "supergroup"))],
    ["a button pressed by a bot", recorded("press", (u) => (u.callback_query.from.is_bot = true))],
  ])("ignores %s: 200, and not a single call", async (_name, update) => {
    const model = bot.useModel(scripted(answer()));

    const response = await webhook(update);

    expect(response.status).toBe(200);
    expect(bot.telegram.calls).toEqual([]);
    expect(model.calls).toEqual([]);
  });

  it.each([
    ["null", null],
    ["a list", []],
    ["a number", 5],
    ["a text", "hello"],
    ["an empty object", {}],
    ["no update_id", { message: { message_id: 1, chat: { id: 1, type: "private" }, from: { id: 1, is_bot: false }, text: "ahoj" } }],
    ["an update_id that is text", { update_id: "7", message: {} }],
    ["a negative update_id", { update_id: -1, message: {} }],
    ["a fractional update_id", { update_id: 1.5, message: {} }],
    ["a message that is not an object", { update_id: 7, message: "ahoj" }],
    ["a message without a chat", { update_id: 7, message: { message_id: 1, from: { id: 1, is_bot: false }, text: "ahoj" } }],
    ["a chat id that is text", { update_id: 7, message: { message_id: 1, chat: { id: "1", type: "private" }, from: { id: 1, is_bot: false }, text: "ahoj" } }],
    ["a text that is a number", { update_id: 7, message: { message_id: 1, chat: { id: 1, type: "private" }, from: { id: 1, is_bot: false }, text: 5 } }],
    ["a button press that is empty", { update_id: 7, callback_query: {} }],
    ["a button press that is a list", { update_id: 7, callback_query: [] }],
    ["a button press without an id", { update_id: 7, callback_query: { from: { id: 1, is_bot: false }, data: "menu" } }],
  ])("ignores %s: 200, and not a single call", async (_name, body) => {
    const model = bot.useModel(scripted(answer()));

    const response = await webhook(body);

    expect(response.status).toBe(200);
    expect(bot.telegram.calls).toEqual([]);
    expect(model.calls).toEqual([]);
  });

  it("answers a button press that came without its message with the expired toast, and nothing else", async () => {
    const update = recorded("press", (u) => delete u.callback_query.message);

    expect((await webhook(update)).status).toBe(200);

    expect(bot.telegram.calls.map((c) => c.method)).toEqual(["answerCallbackQuery"]);
    expect(toasts(bot.telegram)).toEqual(["Toto tlačítko už neplatí."]);
  });

  it("answers a text over 500 characters with the sentence, and does not ask the model", async () => {
    const model = bot.useModel(scripted(answer()));

    await webhook(textFrom("a".repeat(501)));

    expect(shown(bot.telegram)).toEqual([{ kind: "message", text: "Zpráva je moc dlouhá, napište prosím nejvýše 500 znaků.", buttons: [] }]);
    expect(model.calls).toEqual([]);
  });

  it("sends a text of exactly 500 characters to the model", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Ano." })));

    await webhook(textFrom("a".repeat(500)));

    expect(model.calls).toHaveLength(1);
    expect(model.calls[0].messages.at(-1)).toEqual({ role: "user", content: "a".repeat(500) });
  });

  it("does not count a text that was too long towards the limit of messages", async () => {
    bot.useModel(scripted(answer({ reply: "Ano." })));
    for (let i = 0; i < 40; i++) await webhook(textFrom("a".repeat(501), jana));

    await webhook(textFrom("rohlík"));

    expect(shown(bot.telegram).at(-1)?.text).toBe("Ano.");
  });
});
