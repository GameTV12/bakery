import { describe, expect, it } from "vitest";
import { createFakeTelegram } from "@/lib/telegram-fake";
import { registerBot } from "./setup";

const SECRET = "0123456789abcdef-ABCDEF_xyz";

describe("registerBot", () => {
  it("sets the webhook with the secret and the two kinds of update the bot reads, then the commands for everybody and for each language", async () => {
    const telegram = createFakeTelegram();
    const czech = [
      { command: "start", description: "Jak bot funguje" },
      { command: "menu", description: "Nabídka podle kategorií" },
      { command: "cart", description: "Košík" },
    ];

    const webhook = await registerBot(telegram, { publicUrl: "https://bakery8.vercel.app", secret: SECRET });

    expect(webhook).toBe("https://bakery8.vercel.app/api/telegram/webhook");
    expect(telegram.calls.map(({ method, params }) => ({ method, params }))).toEqual([
      {
        method: "setWebhook",
        params: { url: "https://bakery8.vercel.app/api/telegram/webhook", secret_token: SECRET, allowed_updates: ["message", "callback_query"] },
      },
      // Everybody who has no list of their own: Czech, the bot's default.
      { method: "setMyCommands", params: { commands: czech } },
      { method: "setMyCommands", params: { language_code: "cs", commands: czech } },
      // Slovak readers get the Czech texts.
      { method: "setMyCommands", params: { language_code: "sk", commands: czech } },
      {
        method: "setMyCommands",
        params: {
          language_code: "en",
          commands: [
            { command: "start", description: "How the bot works" },
            { command: "menu", description: "The menu by category" },
            { command: "cart", description: "The cart" },
          ],
        },
      },
      { method: "setMyCommands", params: { language_code: "vi", commands: expect.arrayContaining([{ command: "cart", description: "Giỏ hàng" }]) } },
      { method: "setMyCommands", params: { language_code: "uk", commands: expect.arrayContaining([{ command: "cart", description: "Кошик" }]) } },
      { method: "setMyCommands", params: { language_code: "ru", commands: expect.arrayContaining([{ command: "cart", description: "Корзина" }]) } },
      // Last, for every chat (no chat_id): the button that opens the website as the Mini App. One text for all languages.
      {
        method: "setChatMenuButton",
        params: { menu_button: { type: "web_app", text: "Bakery8", web_app: { url: "https://bakery8.vercel.app/" } } },
      },
    ]);
  });

  it("takes an address with a slash at the end", async () => {
    const telegram = createFakeTelegram();

    await registerBot(telegram, { publicUrl: "https://bakery8.vercel.app/", secret: SECRET });

    expect(telegram.calls[0].params.url).toBe("https://bakery8.vercel.app/api/telegram/webhook");
    expect(telegram.calls.at(-1)?.params).toMatchObject({ menu_button: { web_app: { url: "https://bakery8.vercel.app/" } } });
  });

  it.each([
    ["a missing secret", "https://bakery8.vercel.app", undefined, /TELEGRAM_WEBHOOK_SECRET/],
    ["an empty secret", "https://bakery8.vercel.app", "", /TELEGRAM_WEBHOOK_SECRET/],
    ["a secret with a space", "https://bakery8.vercel.app", "abc def", /TELEGRAM_WEBHOOK_SECRET/],
    ["a secret with a letter that is not allowed", "https://bakery8.vercel.app", "abcé", /TELEGRAM_WEBHOOK_SECRET/],
    ["a secret of 257 characters", "https://bakery8.vercel.app", "a".repeat(257), /TELEGRAM_WEBHOOK_SECRET/],
    ["a missing address", undefined, SECRET, /PRODUCTION_URL/],
    ["an empty address", "", SECRET, /PRODUCTION_URL/],
    ["an address that is not https", "http://bakery8.vercel.app", SECRET, /https/],
    ["an address that is no address", "bakery8", SECRET, /https/],
    ["an address of another kind", "ftp://bakery8.vercel.app", SECRET, /https/],
  ])("refuses %s, and calls nothing", async (_name, publicUrl, secret, message) => {
    const telegram = createFakeTelegram();

    await expect(registerBot(telegram, { publicUrl, secret })).rejects.toThrow(message);

    expect(telegram.calls).toEqual([]);
  });

  it("accepts a secret of 256 characters from the allowed alphabet", async () => {
    const telegram = createFakeTelegram();

    await registerBot(telegram, { publicUrl: "https://bakery8.vercel.app", secret: "aZ09_-".repeat(42) + "abcd" });

    expect(telegram.calls[0].params.secret_token).toHaveLength(256);
  });

  it("stops at the first refusal of Telegram and passes it on", async () => {
    const telegram = createFakeTelegram();
    telegram.failNext("setWebhook", new (await import("@/lib/telegram")).TelegramError("setWebhook", 401, "Unauthorized"));

    await expect(registerBot(telegram, { publicUrl: "https://bakery8.vercel.app", secret: SECRET })).rejects.toThrow("setWebhook: 401 Unauthorized");

    expect(telegram.calls.map((c) => c.method)).toEqual(["setWebhook"]);
  });
});
