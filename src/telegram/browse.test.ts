import { afterEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { products } from "@/db/schema";
import { createFakeModel } from "@/lib/model";
import { ASSISTANT_ANSWER } from "../assistant/prompt";
import { answer, request, scripted } from "../../tests/support/assistant";
import { callsOf, insertProduct, jana, press, pressWithData, pressOf, removeProduct, say, sentIds, setUpBot, shown, toasts, tom, webhook } from "../../tests/support/telegram";

const db = getDb();
const bot = setUpBot();

const OVERLOADED = "AI pomocník je teď přetížený, vyberte prosím z menu";
const CATEGORIES = [["Pečivo"], ["Chleby"], ["Dorty"]];
const PASTRY = [["Rohlík – 4,50 Kč"], ["Makový koláč – 35 Kč"], ["Skořicový šnek – 42 Kč"], ["← Kategorie"]];

describe("when the assistant is unavailable", () => {
  it("says so in exactly one sentence with the categories as buttons, and keeps the conversation as it was", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Mám koláč." }), new Error("the model is down"), answer({ reply: "Zase funguji." })));
    await say("koláč");

    await say("rohlík");
    await say("a ještě koláč");

    expect(shown(bot.telegram).map((s) => [s.text, s.buttons])).toEqual([
      ["Mám koláč.", []],
      [OVERLOADED, CATEGORIES],
      ["Zase funguji.", []],
    ]);
    // The failed message left no trace in the conversation.
    expect(model.calls[2].messages.slice(2)).toEqual([
      { role: "user", content: "koláč" },
      { role: "assistant", content: "Mám koláč." },
      { role: "user", content: "a ještě koláč" },
    ]);
  });

  it("says the sentence in the Customer's language", async () => {
    bot.useModel(scripted(new Error("down")));

    await say("roll", tom);

    expect(shown(bot.telegram)[0]).toEqual({
      kind: "message",
      text: "The AI assistant is overloaded right now, please choose from the menu",
      buttons: [["Pastry"], ["Bread"], ["Cakes"]],
    });
  });
});

describe("browsing by category", () => {
  it("opens a category in the same message, and goes back", async () => {
    await say("/menu");
    const menuMessage = sentIds(bot.telegram)[0];

    await press(bot.telegram, "Pečivo");
    expect(shown(bot.telegram).at(-1)).toEqual({ kind: "edit", text: "Pečivo: vyberte výrobek", buttons: PASTRY });
    expect(callsOf(bot.telegram, "editMessageText")[0].params.message_id).toBe(menuMessage);

    await press(bot.telegram, "← Kategorie");
    expect(shown(bot.telegram).at(-1)).toEqual({ kind: "edit", text: "Vyberte kategorii:", buttons: CATEGORIES });
    expect(callsOf(bot.telegram, "editMessageText")[1].params.message_id).toBe(menuMessage);
    // Both presses were answered, without a toast.
    expect(toasts(bot.telegram)).toEqual([undefined, undefined]);
  });

  it("shows the categories again for a category that is gone", async () => {
    await say("/menu");
    // A press on the menu message whose category has been removed since.
    const update = pressOf(bot.telegram, "Pečivo");
    update.callback_query.data = "category:999";

    await webhook(update);

    expect(shown(bot.telegram).at(-1)).toEqual({ kind: "edit", text: "Vyberte kategorii:", buttons: CATEGORIES });
  });

  it("sends a new message when the one with the buttons can no longer be edited", async () => {
    await say("/menu");
    bot.telegram.loseMessage(jana.id, sentIds(bot.telegram)[0]);

    await press(bot.telegram, "Pečivo");

    expect(shown(bot.telegram).map((s) => s.kind)).toEqual(["message", "edit", "message"]);
    expect(shown(bot.telegram).at(-1)).toEqual({ kind: "message", text: "Pečivo: vyberte výrobek", buttons: PASTRY });
  });

  it("is also what /menu@Name gives, without the greeting; any other command gives the greeting first", async () => {
    await say("/menu@Bakery8Bot");
    await say("/pomoc");

    expect(shown(bot.telegram).map((s) => [s.text.slice(0, 18), s.buttons.length])).toEqual([
      ["Vyberte kategorii:", 3],
      ["Dobrý den, jsem po", 0],
      ["Vyberte kategorii:", 3],
    ]);
  });

  it("sends the photo card of a Product with the time it is ready, and a plus button that works", async () => {
    await say("/menu");
    await press(bot.telegram, "Pečivo");

    await press(bot.telegram, "Makový koláč – 35 Kč");

    expect(shown(bot.telegram).at(-1)).toEqual({
      kind: "photo",
      text: "Makový koláč – 35 Kč\nKulatý koláč s mákem.\nNejdříve: dnes v 10:00\nilustrační foto",
      buttons: [["+ 1 ks do košíku"]],
    });
    await press(bot.telegram, "+ 1 ks do košíku");
    expect(toasts(bot.telegram).at(-1)).toBe("V košíku: 1× Makový koláč");
    expect(shown(bot.telegram).at(-1)).toEqual({
      kind: "message",
      text: "🛒 Košík, celkem 35 Kč\n1× Makový koláč – 35 Kč",
      buttons: [["− Makový koláč", "+ Makový koláč"], ["🕒 Rezervovat: vybrat čas"]],
    });
  });

  it("shows a cake that can only be had later with its day, and a Product without a photo as text", async () => {
    await say("/menu");
    await press(bot.telegram, "Dorty");
    await press(bot.telegram, "Čokoládový dort – 450 Kč");
    await press(bot.telegram, "Pečivo");
    await press(bot.telegram, "Skořicový šnek – 42 Kč");

    expect(
      shown(bot.telegram)
        .filter((s) => s.kind !== "edit" && s.text.includes("Nejdříve"))
        .map((s) => [s.kind, s.text]),
    ).toEqual([
      ["photo", "Čokoládový dort – 450 Kč\nDort na objednávku.\nNejdříve: ne 6. 12. v 9:00\nilustrační foto"],
      ["message", "Skořicový šnek – 42 Kč\nSpirála.\nNejdříve: dnes v 10:00"],
    ]);
  });

  it("shows a Product that has no Bake Run with the sentence and no button", async () => {
    await say("/menu");
    await press(bot.telegram, "Chleby");

    await press(bot.telegram, "Žitný chléb – 65 Kč");

    expect(shown(bot.telegram).at(-1)).toEqual({
      kind: "photo",
      text: "Žitný chléb – 65 Kč\nKváskový.\nV nejbližších 14 dnech nelze rezervovat.\nilustrační foto",
      buttons: [],
    });
  });

  it("tells a Product that has left the menu that it is gone", async () => {
    await webhook(pressWithData("product:123456"));

    expect(toasts(bot.telegram)).toEqual(["Tento výrobek už v nabídce není."]);
    expect(shown(bot.telegram)).toEqual([]);
  });

  describe("with a long name", () => {
    afterEach(() => removeProduct(db, "long-name"));

    it("cuts the text of a button to 64 characters", async () => {
      await insertProduct(db, { slug: "long-name", name: "Š".repeat(100), priceMinor: 9900, category: "chleby", sortOrder: 9 });
      await say("/menu");

      await press(bot.telegram, "Chleby");

      const [longButton] = shown(bot.telegram).at(-1)!.buttons[1];
      expect(longButton).toBe(`${"Š".repeat(63)}…`);
      expect(longButton.length).toBe(64);
    });
  });
});

describe("the limit of 30 messages in 10 minutes for each chat", () => {
  const always = () => createFakeModel({ [ASSISTANT_ANSWER]: () => answer({ reply: "Ok." }) });

  it("answers the 31st message with the sentence and the categories, calls no model, and leaves other chats alone", async () => {
    const model = bot.useModel(always());
    for (let i = 0; i < 30; i++) await say(`zpráva ${i}`);
    expect(model.calls).toHaveLength(30);

    await say("zpráva 30");
    await say("hello", tom);

    expect(model.calls).toHaveLength(31);
    expect(shown(bot.telegram).slice(-2).map((s) => [s.text, s.buttons])).toEqual([
      ["Příliš mnoho zpráv. Zkuste to prosím za chvíli.", CATEGORIES],
      ["Ok.", []],
    ]);
  });

  it("counts the option of a question like any other message", async () => {
    // 27 messages, then three misses that end in a question: 30 messages in the window, so the option is the 31st.
    const miss = (n: number) => answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)] });
    const asks = answer({ reply: "Nic.", requests: [request(3, "new", "pizza 3")], question: "Co z toho?", options: ["Sladké", "Slané"] });
    const model = bot.useModel(scripted(...Array.from({ length: 27 }, () => answer({ reply: "Ok." })), miss(1), miss(2), asks));
    for (let i = 0; i < 27; i++) await say(`zpráva ${i}`);
    for (const n of [1, 2, 3]) await say(`pizza ${n}`);
    expect(model.calls).toHaveLength(30);

    await press(bot.telegram, "Sladké");

    expect(model.calls).toHaveLength(30);
    expect(shown(bot.telegram).at(-1)?.text).toBe("Příliš mnoho zpráv. Zkuste to prosím za chvíli.");
  });
});

describe("a category of 120 Products", () => {
  afterEach(async () => {
    const rows = await db.select({ slug: products.slug }).from(products);
    for (const row of rows) if (row.slug.startsWith("many-")) await removeProduct(db, row.slug);
  });

  it("gives at most 100 buttons, and the last one is still back", async () => {
    for (let i = 1; i <= 120; i++) await insertProduct(db, { slug: `many-${i}`, name: `Výrobek ${i}`, category: "dorty", sortOrder: 100 + i });
    await say("/menu");

    await press(bot.telegram, "Dorty");

    const buttons = shown(bot.telegram).at(-1)!.buttons.flat();
    expect(buttons).toHaveLength(100);
    expect(buttons.at(-1)).toBe("← Kategorie");
    expect(buttons.at(0)).toBe("Čokoládový dort – 450 Kč");
  });
});
