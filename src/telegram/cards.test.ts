import { eq, sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { categories, standardSchedule } from "@/db/schema";
import { TelegramError } from "@/lib/telegram";
import { answer, match, request, scripted } from "../../tests/support/assistant";
import { callsOf, insertProduct, plain, press, removeProduct, say, setUpBot, shown, toasts } from "../../tests/support/telegram";

const db = getDb();
const bot = setUpBot();

const kolacCard = () =>
  answer({ reply: "Tady je koláč.", requests: [request(1, "new", "koláč s mákem", { quantity: 2 })], matches: [match(1, bot.menu.kolac, 95)] });

describe("the cards", () => {
  it("is a photo with a plain caption (name, price, description, phrase, label) and one button", async () => {
    bot.useModel(scripted(kolacCard()));

    await say("2 koláče s mákem");

    const [, photo] = bot.telegram.calls.filter((c) => c.method !== "sendChatAction");
    expect(photo.method).toBe("sendPhoto");
    expect({ ...photo.params, caption: plain(String(photo.params.caption)) }).toEqual({
      chat_id: 1000000001,
      photo: "https://bakery8.test/products/makovy-kolac.jpg",
      caption: "Makový koláč – 35 Kč\nKulatý koláč s mákem.\n→ koláč s mákem\nilustrační foto",
      reply_markup: { inline_keyboard: [[{ text: "+ 2 ks do košíku", callback_data: expect.stringMatching(/^add:\d+:2$/) }]] },
    });
  });

  it("sends the reply first and the cards after it, in the order of the answer", async () => {
    bot.useModel(
      scripted(
        answer({
          reply: "Tady je to, co hledáte.",
          requests: [request(1, "new", "koláč s mákem", { quantity: 1 }), request(2, "new", "rohlík", { quantity: 3 })],
          matches: [match(1, bot.menu.kolac, 95), match(2, bot.menu.rohlik, 90)],
        }),
      ),
    );

    await say("koláč s mákem a 3 rohlíky");

    expect(shown(bot.telegram).map((s) => [s.kind, s.text.split("\n")[0]])).toEqual([
      ["message", "Tady je to, co hledáte."],
      ["photo", "Makový koláč – 35 Kč"],
      ["photo", "Rohlík – 4,50 Kč"],
    ]);
  });

  it("is a text message with the same button when the Product has no photo, without the label", async () => {
    bot.useModel(scripted(answer({ reply: "Ano.", requests: [request(1, "new", "skořicový šnek", { quantity: 1 })], matches: [match(1, bot.menu.snek, 95)] })));

    await say("šnek");

    expect(shown(bot.telegram)[1]).toEqual({
      kind: "message",
      text: "Skořicový šnek – 42 Kč\nSpirála.\n→ skořicový šnek",
      buttons: [["+ 1 ks do košíku"]],
    });
  });

  it("is a text message when the public address is not known", async () => {
    vi.stubEnv("PRODUCTION_URL", "");
    bot.useModel(scripted(kolacCard()));

    await say("2 koláče s mákem");

    expect(shown(bot.telegram)[1]).toEqual({
      kind: "message",
      text: "Makový koláč – 35 Kč\nKulatý koláč s mákem.\n→ koláč s mákem",
      buttons: [["+ 2 ks do košíku"]],
    });
  });

  it("builds the photo's address from the public address with or without a trailing slash", async () => {
    vi.stubEnv("PRODUCTION_URL", "https://bakery8.test/");
    bot.useModel(scripted(kolacCard()));

    await say("2 koláče s mákem");

    expect(callsOf(bot.telegram, "sendPhoto")[0].params.photo).toBe("https://bakery8.test/products/makovy-kolac.jpg");
  });

  it("falls back to the text card when Telegram refuses the photo (a 400): a photo is never the reason a Product cannot be reserved", async () => {
    bot.telegram.failNext("sendPhoto", new TelegramError("sendPhoto", 400, "Bad Request: wrong type of the web page content"));
    bot.useModel(scripted(kolacCard()));

    const response = await say("2 koláče s mákem");

    expect(response.status).toBe(200);
    expect(shown(bot.telegram).map((s) => s.kind)).toEqual(["message", "photo", "message"]);
    expect(shown(bot.telegram)[2]).toEqual({
      kind: "message",
      text: "Makový koláč – 35 Kč\nKulatý koláč s mákem.\n→ koláč s mákem",
      buttons: [["+ 2 ks do košíku"]],
    });
  });

  it("ends the update when the Customer has blocked the bot (a 403): no more cards are sent, the answer is still 200", async () => {
    bot.telegram.failNext("sendPhoto", new TelegramError("sendPhoto", 403, "Forbidden: bot was blocked by the user"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    bot.useModel(
      scripted(
        answer({
          requests: [request(1, "new", "koláč", { quantity: 1 }), request(2, "new", "rohlík", { quantity: 1 })],
          matches: [match(1, bot.menu.kolac, 95), match(2, bot.menu.rohlik, 90)],
        }),
      ),
    );

    const response = await say("koláč a rohlík");

    expect(response.status).toBe(200);
    expect(shown(bot.telegram).map((s) => s.kind)).toEqual(["message", "photo"]);
    expect(console.error).toHaveBeenCalledWith("telegram: the update failed: sendPhoto: 403 Forbidden: bot was blocked by the user");
  });
});

describe("the limits of a card", () => {
  const SLUG = "limit-test";

  afterEach(() => removeProduct(db, SLUG));

  /** A Product in the first category that has Bake Runs, with a photo, and the model's answer that shows it. */
  async function withProduct(values: { name?: string; description: string; phrase?: string }): Promise<number> {
    const id = await insertProduct(db, { slug: SLUG, name: values.name ?? "Dlouhý popis", description: values.description, priceMinor: 9900, photo: "/products/rohlik.webp" });
    bot.useModel(scripted(answer({ reply: "Ano.", requests: [request(1, "new", values.phrase ?? "dlouhý", { quantity: 1 })], matches: [match(1, id, 95)] })));
    return id;
  }

  it.each([
    ["plain text", "Dlouhý popis. ".repeat(200)],
    ["emoji, cut in the middle of a pair when cut naively", "😀".repeat(1500)],
    ["emoji after one letter, cut in the middle of a pair the other way", `a${"😀".repeat(1500)}`],
  ])("keeps the caption within 1,024 characters and shortens only the description: %s", async (_name, description) => {
    await withProduct({ name: "Dlouhý popis", description });

    await say("dlouhý");

    const caption = plain(String(callsOf(bot.telegram, "sendPhoto")[0].params.caption));
    expect(caption.length).toBeLessThanOrEqual(1024);
    expect(caption.length).toBeGreaterThan(1000);
    const lines = caption.split("\n");
    expect(lines[0]).toBe("Dlouhý popis – 99 Kč");
    expect(lines.slice(2)).toEqual(["→ dlouhý", "ilustrační foto"]);
    expect(lines[1].endsWith("…")).toBe(true);
    // A lone half of an emoji would have been replaced by the client on the way out.
    expect(caption).not.toContain("�");
  });

  it("keeps the name, the price, the phrase and the label when the name and the phrase are as long as they can be", async () => {
    await withProduct({ name: "N".repeat(100), description: "D".repeat(2000), phrase: "p".repeat(80) });

    await say("dlouhý");

    const caption = plain(String(callsOf(bot.telegram, "sendPhoto")[0].params.caption));
    expect(caption.length).toBeLessThanOrEqual(1024);
    expect(caption.split("\n")).toEqual([`${"N".repeat(100)} – 99 Kč`, expect.stringMatching(/^D+…$/), `→ ${"p".repeat(80)}`, "ilustrační foto"]);
  });

  it("leaves no empty line when the description is empty", async () => {
    await withProduct({ description: "" });

    await say("dlouhý");

    expect(plain(String(callsOf(bot.telegram, "sendPhoto")[0].params.caption))).toBe("Dlouhý popis – 99 Kč\n→ dlouhý\nilustrační foto");
  });

  it("gives callback data of at most 64 bytes also for the highest id a Product can have", async () => {
    const [category] = await db.select().from(categories).where(eq(categories.slug, "pecivo"));
    await db.execute(sql`INSERT INTO products (id, category_id, slug, name, description, price_minor, photo) OVERRIDING SYSTEM VALUE
      VALUES (2147483647, ${category.id}, ${SLUG}, '{"cs":"Poslední"}'::jsonb, '{"cs":""}'::jsonb, 1000, '/products/rohlik.webp')`);
    await db.insert(standardSchedule).values({ productId: 2147483647, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 10 });
    bot.useModel(scripted(answer({ requests: [request(1, "new", "poslední", { quantity: 100 })], matches: [match(1, 2147483647, 95)] })));

    await say("poslední");

    // The fake refuses a button of more than 64 bytes, so the card would have failed.
    expect(shown(bot.telegram)[1].buttons).toEqual([["+ 100 ks do košíku"]]);
    // And the button is read back: the Product is in the cart.
    await press(bot.telegram, "+ 100 ks do košíku");
    expect(toasts(bot.telegram)).toEqual(["V košíku: 100× Poslední"]);
    expect(shown(bot.telegram).at(-1)?.text).toBe("🛒 Košík, celkem 1 000 Kč\n100× Poslední – 1 000 Kč");
  });
});
