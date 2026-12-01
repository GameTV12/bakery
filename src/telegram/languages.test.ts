import { describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { answer, match, request, scripted } from "../../tests/support/assistant";
import { callsOf, jana, type Person, plain, press, pressWithData, say, setUpBot, shown, toasts, tom, webhook, withoutTable } from "../../tests/support/telegram";

const bot = setUpBot();

describe("the language of the bot's own texts", () => {
  it.each([
    ["cs", "Dobrý den, jsem pomo"],
    ["en", "Hello, I'm the assis"],
    ["en-GB", "Hello, I'm the assis"],
    ["vi", "Xin chào, tôi là trợ"],
    ["uk", "Добрий день, я помі"],
    ["ru", "Здравствуйте, я помо"],
    // Slovak readers read Czech, as on the website, and a language that has no texts gets Czech.
    ["sk", "Dobrý den, jsem pomo"],
    ["de", "Dobrý den, jsem pomo"],
    ["constructor", "Dobrý den, jsem pomo"],
    ["__proto__", "Dobrý den, jsem pomo"],
    [undefined, "Dobrý den, jsem pomo"],
  ])("greets a Telegram language of %s with the words %j", async (language, greeting) => {
    const who: Person = { id: 1000000050, language_code: language };

    await say("/start", who);

    expect(shown(bot.telegram)[0].text.startsWith(greeting)).toBe(true);
  });

  it("writes the names, the descriptions, the prices, the buttons and the cart in English for an English Telegram", async () => {
    bot.useModel(scripted(answer({ reply: "Tady je koláč.", requests: [request(1, "new", "poppy seed", { quantity: 2 })], matches: [match(1, bot.menu.kolac, 95)] })));

    await say("2 poppy seed tarts", tom);
    await press(bot.telegram, "+ Add 2 to the cart", tom);

    expect(shown(bot.telegram).slice(0, 2)).toEqual([
      // The assistant's reply is the model's own text: it is sent as it is.
      { kind: "message", text: "Tady je koláč.", buttons: [] },
      {
        kind: "photo",
        text: "Poppy seed tart – CZK 35\nA round tart with poppy seeds.\n→ poppy seed\nillustrative photo",
        buttons: [["+ Add 2 to the cart"]],
      },
    ]);
    expect(toasts(bot.telegram)).toEqual(["In the cart: 2× Poppy seed tart"]);
    expect(shown(bot.telegram)[2]).toEqual({
      kind: "message",
      text: "🛒 Cart, total CZK 70\n2× Poppy seed tart – CZK 70",
      buttons: [["− Poppy seed tart", "+ Poppy seed tart"], ["🕒 Reserve: choose a time"]],
    });
  });

  it("writes the browsing in English too: the categories, the Products and the time", async () => {
    await say("/menu", tom);
    await press(bot.telegram, "Pastry", tom);
    await press(bot.telegram, "Poppy seed tart – CZK 35", tom);

    expect(shown(bot.telegram).map((s) => [s.kind, s.text])).toEqual([
      ["message", "Choose a category:"],
      ["edit", "Pastry: choose a product"],
      ["photo", "Poppy seed tart – CZK 35\nA round tart with poppy seeds.\nEarliest: today at 10:00\nillustrative photo"],
    ]);
  });

  it("writes the cart in Czech for a Czech Telegram, with the price formatted the Czech way", async () => {
    bot.useModel(scripted(answer({ requests: [request(1, "new", "rohlík", { quantity: 3 })], matches: [match(1, bot.menu.rohlik, 95)] })));
    await say("3 rohlíky", jana);

    await press(bot.telegram, "+ 3 ks do košíku", jana);

    expect(shown(bot.telegram).at(-1)?.text).toBe("🛒 Košík, celkem 13,50 Kč\n3× Rohlík – 13,50 Kč");
  });
});

describe("the toasts of the presses", () => {
  it("are in the language of the Telegram: a button that has expired, a Product that is gone, a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    bot.useModel(scripted(answer({ requests: [request(1, "new", "poppy seed", { quantity: 1 })], matches: [match(1, bot.menu.kolac, 95)] })));
    await say("poppy seed", tom);

    await webhook(pressWithData("nonsense", tom));
    await webhook(pressWithData("add:2147483647:1", tom));
    await withoutTable(getDb(), "telegram_chats", () => press(bot.telegram, "+ Add 1 to the cart", tom));

    expect(toasts(bot.telegram)).toEqual(["This button no longer works.", "This product is no longer on the menu.", "Something went wrong. Please try again."]);
  });
});

describe("the language of the notices", () => {
  const rye = (language: string) => answer({ reply: "Dobře.", language, requests: [request(1, "new", "rye bread", { quantity: 1 })], matches: [match(1, bot.menu.chleb, 90)] });

  it("is the language of the message, not of the Telegram: the sentence and the name in the notice follow what the Customer wrote", async () => {
    bot.useModel(scripted(rye("en"), rye("cs")));

    await say("rye bread", jana);
    await say("žitný chléb", tom);

    expect(shown(bot.telegram).map((s) => s.text.split("\n\n")[1])).toEqual([
      "Rye bread: 1 pc cannot be reserved in the next 14 days.",
      "Žitný chléb: 1 ks v nejbližších 14 dnech nelze rezervovat.",
    ]);
  });

  it("is the language of the Telegram when the model names none that the bot knows", async () => {
    bot.useModel(scripted(rye("xx")));

    await say("rye bread", tom);

    expect(shown(bot.telegram)[0].text.split("\n\n")[1]).toBe("Rye bread: 1 pc cannot be reserved in the next 14 days.");
  });

  it("leaves the cards in the language of the Telegram", async () => {
    bot.useModel(scripted(answer({ language: "cs", requests: [request(1, "new", "rohlík")], matches: [match(1, bot.menu.rohlik, 90)] })));

    await say("rohlík", tom);

    expect(plain(String(callsOf(bot.telegram, "sendPhoto")[0].params.caption))).toContain("Roll – CZK 4.50");
  });
});
