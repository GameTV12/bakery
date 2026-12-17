import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { telegramChats, unmetRequests } from "@/db/schema";
import { answer, match, request, scripted } from "../../tests/support/assistant";
import { callsOf, jana, press, pressOf, recorded, say, setUpBot, shown, toasts, tom, until, webhook } from "../../tests/support/telegram";
import { TEXT_MAX } from "./limits";

const bot = setUpBot();

describe("the assistant in Telegram", () => {
  it("shows the typing action, then the reply and the notices in one message", async () => {
    bot.useModel(scripted(answer({ reply: "Pizzu nepečeme, ale mám jiné věci.", requests: [request(1, "new", "pizza")] })));

    const response = await say("pizza");

    expect(response.status).toBe(200);
    expect(bot.telegram.calls.map((c) => c.method)).toEqual(["sendChatAction", "sendMessage"]);
    expect(bot.telegram.calls[0].params).toEqual({ chat_id: jana.id, action: "typing" });
    expect(shown(bot.telegram)).toEqual([
      { kind: "message", text: "Pizzu nepečeme, ale mám jiné věci.\n\nNic jako „pizza“ nepečeme.", buttons: [] },
    ]);
  });

  it("sends the Customer's text to the model as the last message, alone and exact", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Ano." })));

    await say("koláč s mákem a 2 rohlíky");

    expect(model.calls).toHaveLength(1);
    expect(model.calls[0].messages.at(-1)).toEqual({ role: "user", content: "koláč s mákem a 2 rohlíky" });
  });

  it("continues the conversation with the next message", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Mám koláč." }), answer({ reply: "Mám i rohlík." })));

    await say("koláč");
    await say("a rohlík");

    expect(model.calls[1].messages.slice(-3)).toEqual([
      { role: "user", content: "koláč" },
      { role: "assistant", content: "Mám koláč." },
      { role: "user", content: "a rohlík" },
    ]);
  });

  it("keeps the conversations of two chats apart", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Pro Janu." }), answer({ reply: "For Tom." }), answer({ reply: "Pro Janu podruhé." })));

    await say("koláč", jana);
    await say("a roll", tom);
    await say("a rohlík", jana);

    // The catalog and the state come first; then only the conversation of this chat.
    expect(model.calls[1].messages.slice(2)).toEqual([{ role: "user", content: "a roll" }]);
    expect(model.calls[2].messages.slice(-3)).toEqual([
      { role: "user", content: "koláč" },
      { role: "assistant", content: "Pro Janu." },
      { role: "user", content: "a rohlík" },
    ]);
    expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Pro Janu.", "For Tom.", "Pro Janu podruhé."]);
    expect(callsOf(bot.telegram, "sendMessage").map((c) => c.params.chat_id)).toEqual([jana.id, tom.id, jana.id]);
  });

  it("sends nothing of the person to the model: no name, no username, no chat id", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Ano." }), answer({ reply: "Ano." })));

    await say("koláč", jana);
    await say("rohlík", jana);

    const sent = JSON.stringify(model.calls);
    for (const secret of ["Jana", "Nováková", "jana_novakova", String(jana.id)]) expect(sent).not.toContain(secret);
  });

  it("masks an introduction in the text before it reaches the model (the engine does it)", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Ano." })));

    await say("Jmenuji se Jana Nováková a chci rohlík, můj telefon je 602 123 456");

    expect(model.calls[0].messages.at(-1)).toEqual({ role: "user", content: "Jmenuji se [name] a chci rohlík, můj telefon je [phone]" });
  });

  it("keeps the conversation when a phrase was cut in the middle of an emoji by the engine's limit of 80 characters", async () => {
    const phrase = `${"x".repeat(79)}😀`;
    const model = bot.useModel(
      scripted(
        answer({ reply: "Mám koláč.", requests: [request(1, "new", phrase, { quantity: 1 })], matches: [match(1, bot.menu.kolac, 95)] }),
        answer({ reply: "Mám i rohlík." }),
      ),
    );

    await say("hledám koláč");
    await say("a rohlík");

    expect(model.calls[1].messages.slice(-3)).toEqual([
      { role: "user", content: "hledám koláč" },
      { role: "assistant", content: "Mám koláč." },
      { role: "user", content: "a rohlík" },
    ]);
  });
});

describe("the question with buttons", () => {
  const missed = (n: number) => answer({ reply: "Nic takového nemáme.", requests: [request(n, "new", `pizza ${n}`)] });
  const asking = () => answer({ reply: "Pořád nic.", requests: [request(3, "new", "pizza 3")], question: "Máte na mysli něco z toho?", options: ["Sladké", "Slané"] });

  /** Three failed attempts in a row: the third answer comes with the question. */
  async function threeMisses(...next: Parameters<typeof scripted>) {
    const model = bot.useModel(scripted(missed(1), missed(2), asking(), ...next));
    await say("pizza 1");
    await say("pizza 2");
    await say("pizza 3");
    return model;
  }

  it("is sent last, with the options as buttons, one in each row", async () => {
    await threeMisses();

    expect(shown(bot.telegram).slice(-2)).toEqual([
      { kind: "message", text: "Pořád nic.\n\nNic jako „pizza 3“ nepečeme.", buttons: [] },
      { kind: "message", text: "Máte na mysli něco z toho?", buttons: [["Sladké"], ["Slané"]] },
    ]);
  });

  it("offers the categories when the model gave no question", async () => {
    bot.useModel(scripted(missed(1), missed(2), answer({ reply: "Pořád nic.", requests: [request(3, "new", "pizza 3")] })));
    await say("pizza 1");
    await say("pizza 2");
    await say("pizza 3");

    expect(shown(bot.telegram).at(-1)).toEqual({
      kind: "message",
      text: "Co přesně hledáte? Vyberte, nebo to popište jinak.",
      buttons: [["Pečivo"], ["Chleby"], ["Dorty"]],
    });
  });

  it("is answered by a press: the toast, the question edited without buttons, and the option sent as the next message", async () => {
    const model = await threeMisses(answer({ reply: "Mám koláč.", requests: [request(4, "new", "sladké")], matches: [match(4, bot.menu.kolac, 80)] }));

    await press(bot.telegram, "Slané");

    // The press is answered at once, before the model is asked; the question loses its buttons so it cannot be pressed twice.
    const afterThree = bot.telegram.calls.map((c) => c.method).slice(-5);
    expect(afterThree.slice(0, 3)).toEqual(["answerCallbackQuery", "editMessageText", "sendChatAction"]);
    expect(toasts(bot.telegram)).toEqual([undefined]);
    expect(bot.telegram.calls.find((c) => c.method === "editMessageText")?.params).toMatchObject({
      text: "Máte na mysli něco z toho?\n→ Slané",
      reply_markup: { inline_keyboard: [] },
    });
    expect(model.calls.at(-1)?.messages.at(-1)).toEqual({ role: "user", content: "Slané" });
    expect(shown(bot.telegram).slice(-3).map((s) => [s.kind, s.text.split("\n")[0]])).toEqual([
      ["edit", "Máte na mysli něco z toho?"],
      ["message", "Mám koláč."],
      ["photo", "Makový koláč – 35 Kč"],
    ]);
  });

  it("is expired when the pressed message is an InaccessibleMessage (it has no keyboard to read the option from), and the newest question can still be pressed", async () => {
    const model = await threeMisses(answer({ reply: "Mám." }));
    const question = pressOf(bot.telegram, "Slané").callback_query.message.message_id;
    const before = bot.telegram.calls.length;

    // The very message of the newest question, but the client sent no content of it.
    await webhook(recorded("press-inaccessible", (u) => (u.callback_query.message.message_id = question)));

    expect(bot.telegram.calls.slice(before).map((c) => [c.method, c.params.text])).toEqual([["answerCallbackQuery", "Toto tlačítko už neplatí."]]);
    expect(model.calls).toHaveLength(3);
    await press(bot.telegram, "Slané");
    expect(model.calls).toHaveLength(4);
  });

  it("is expired when the pressed message has no such button, and the newest question can still be pressed", async () => {
    const model = await threeMisses(answer({ reply: "Mám." }));
    const wrong = pressOf(bot.telegram, "Slané");
    wrong.callback_query.data = "option:7";
    const before = bot.telegram.calls.length;

    await webhook(wrong);

    expect(bot.telegram.calls.slice(before).map((c) => [c.method, c.params.text])).toEqual([["answerCallbackQuery", "Toto tlačítko už neplatí."]]);
    expect(model.calls).toHaveLength(3);
    await press(bot.telegram, "Slané");
    expect(model.calls).toHaveLength(4);
  });

  it("can be pressed once: two presses at the same moment make one model call, the other is expired", async () => {
    const model = await threeMisses(answer({ reply: "Mám koláč." }));
    const update = pressOf(bot.telegram, "Slané");
    const again = pressOf(bot.telegram, "Slané");

    await Promise.all([webhook(update), webhook(again)]);

    expect(model.calls).toHaveLength(4);
    expect(toasts(bot.telegram).sort()).toEqual(["Toto tlačítko už neplatí.", undefined].sort());
    expect(callsOf(bot.telegram, "editMessageText")).toHaveLength(1);
  });

  it("can be pressed after a press on a card changed the cart, and the conversation goes on", async () => {
    const miss = (n: number) => answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)] });
    const model = bot.useModel(
      scripted(
        answer({ reply: "Tady je koláč.", requests: [request(1, "new", "koláč", { quantity: 1 })], matches: [match(1, bot.menu.kolac, 95)] }),
        miss(2),
        miss(3),
        answer({ reply: "Nic.", requests: [request(4, "new", "pizza 4")], question: "Co z toho?", options: ["Sladké", "Slané"] }),
        answer({ reply: "Mám." }),
      ),
    );
    for (const text of ["koláč", "pizza 2", "pizza 3", "pizza 4"]) await say(text);

    await press(bot.telegram, "+ 1 ks do košíku");
    await press(bot.telegram, "Slané");

    expect(toasts(bot.telegram)).toEqual(["V košíku: 1× Makový koláč", undefined]);
    // The conversation was not cleared by the cart press: the turns before the option are still there.
    expect(model.calls.at(-1)!.messages.slice(2).map((message) => message.content)).toEqual([
      "pizza 3",
      "Nic.",
      "pizza 4",
      "Nic.\nCo z toho? (Sladké / Slané)",
      "Slané",
    ]);
  });

  it("is expired when it is not the newest: a later answer without a question makes the old one unpressable", async () => {
    const model = await threeMisses(answer({ reply: "Ještě něco?" }));
    const old = pressOf(bot.telegram, "Slané");
    await say("a ještě něco");

    await webhook(old);

    expect(model.calls).toHaveLength(4);
    expect(toasts(bot.telegram)).toEqual(["Toto tlačítko už neplatí."]);
    expect(callsOf(bot.telegram, "editMessageText")).toEqual([]);
  });

  it("keeps a newer question when the answer to an option, which waited for the model meanwhile, has none", async () => {
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => (release = resolve));
    const miss = (n: number) => answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)] });
    const model = await threeMisses(
      async () => {
        await waiting;
        return answer({ reply: "Mám." });
      },
      miss(4),
      miss(5),
      miss(6),
      answer({ reply: "Nic.", requests: [request(7, "new", "pizza 7")], question: "Druhá otázka?", options: ["Druhá", "Jiná"] }),
      answer({ reply: "Hotovo." }),
    );
    const pressing = press(bot.telegram, "Slané");
    await until(() => model.calls.length === 4, "the model to be asked about the option");
    // While the model thinks about the first option, the Customer types on and gets a second question.
    for (const n of [4, 5, 6, 7]) await say(`pizza ${n}`);
    release();
    await pressing;

    await press(bot.telegram, "Druhá");

    expect(toasts(bot.telegram)).toEqual([undefined, undefined]);
    expect(model.calls.at(-1)?.messages.at(-1)).toEqual({ role: "user", content: "Druhá" });
  });

  it("is expired when a newer question has been asked, and the newer one can be pressed", async () => {
    const miss = (n: number) => answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)] });
    const asks = (n: number, option: string) =>
      answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)], question: `Otázka ${n}?`, options: [option, "Jiné"] });
    const model = bot.useModel(scripted(miss(1), miss(2), asks(3, "První"), miss(4), miss(5), miss(6), asks(7, "Druhá"), answer({ reply: "Mám." })));
    for (const n of [1, 2, 3]) await say(`pizza ${n}`);
    const first = pressOf(bot.telegram, "První");
    // The fourth miss gives up honestly; three more make the next question.
    for (const n of [4, 5, 6, 7]) await say(`pizza ${n}`);

    await webhook(first);
    await press(bot.telegram, "Druhá");

    expect(toasts(bot.telegram)).toEqual(["Toto tlačítko už neplatí.", undefined]);
    expect(model.calls.at(-1)?.messages.at(-1)).toEqual({ role: "user", content: "Druhá" });
    expect(model.calls).toHaveLength(8);
  });
});

describe("a conversation that was stored in a state the bot cannot read", () => {
  it.each([
    ["JSON of the wrong shape", JSON.stringify({ requests: "x", messages: 5 })],
    ["JSON with a message that is not valid", JSON.stringify({ requests: [], messages: [{ role: "robot", content: "x" }], lastCards: [], failedAttempts: 0 })],
    ["text that is not JSON", "{not json"],
    ["an empty text", ""],
  ])("starts a new conversation for %s", async (_name, stored) => {
    const model = bot.useModel(scripted(answer({ reply: "Ano." })));
    await getDb().insert(telegramChats).values({ chatId: jana.id, conversation: stored });

    await say("koláč");

    expect(model.calls[0].messages.slice(2)).toEqual([{ role: "user", content: "koláč" }]);
    expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Ano."]);
  });
});

describe("a message that names more Products than one message can answer", () => {
  it("gets one message, whose notice lists 10 of the remaining phrases and is within the limit of a message", async () => {
    const phrase = (i: number) => `zboží ${String(i).padStart(2, "0")}`;
    const requests = Array.from({ length: 70 }, (_, i) => request(i + 1, "new", phrase(i)));
    bot.useModel(scripted(answer({ reply: "Hledám.", requests })));

    await say("hodně věcí");

    const texts = shown(bot.telegram).map((s) => s.text);
    expect(texts).toHaveLength(1);
    expect(texts[0].length).toBeLessThanOrEqual(TEXT_MAX);
    expect(texts[0].startsWith("Hledám.\n\n")).toBe(true);
    // The first 10 are answered; the notice lists the next 10 of the 60 that are left, and no others.
    const [, listed] = texts[0].match(/Zbytek \(([^)]*)\)/) ?? [];
    expect(listed?.split(", ")).toEqual(Array.from({ length: 10 }, (_, i) => phrase(i + 10)));
  });
});

describe("what the owner learns of a miss in Telegram", () => {
  beforeEach(async () => {
    await getDb().delete(unmetRequests);
  });

  it("stores one row for a search that found nothing, in the language of the message", async () => {
    bot.useModel(scripted(answer({ language: "en", requests: [request(1, "new", "pizza", { description: "pizza with mushrooms" })] })));

    await say("pizza with mushrooms");

    const rows = await getDb().select().from(unmetRequests);
    expect(rows.map(({ phrase, description, language }) => ({ phrase, description, language }))).toEqual([
      { phrase: "pizza", description: "pizza with mushrooms", language: "en" },
    ]);
  });

  it("stores nothing of the person: no name, no username, no chat id, no phone", async () => {
    bot.useModel(
      scripted((call) =>
        answer({ requests: [request(1, "new", call.messages.at(-1)!.content, { description: call.messages.at(-1)!.content })] }),
      ),
    );

    await say("Jmenuji se Jana Nováková, tel. 777 123 456, chci pizzu", jana);

    const stored = JSON.stringify(await getDb().select().from(unmetRequests));
    expect(stored).toContain("pizzu");
    for (const secret of ["Jana", "Nováková", "jana_novakova", "777", "123", "456", String(jana.id)]) expect(stored).not.toContain(secret);
  });

  it("stores nothing for a message that searched for nothing", async () => {
    bot.useModel(scripted(answer({ reply: "Dobrý den." })));

    await say("ahoj");

    expect(await getDb().select().from(unmetRequests)).toEqual([]);
  });
});
