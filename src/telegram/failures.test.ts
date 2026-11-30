import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { TelegramError } from "@/lib/telegram";
import { answer, match, request, scripted } from "../../tests/support/assistant";
import { callsOf, press, say, setUpBot, shown, toasts, tom, withoutTable } from "../../tests/support/telegram";

const db = getDb();
const bot = setUpBot();

const FAILED = "Něco se nepovedlo. Zkuste to prosím znovu.";
const kolacCard = () => answer({ reply: "Tady je koláč.", requests: [request(1, "new", "koláč", { quantity: 1 })], matches: [match(1, bot.menu.kolac, 95)] });
const down = (method: "sendPhoto" | "sendMessage", code = 500) => new TelegramError(method, code, code === 403 ? "Forbidden: bot was blocked by the user" : "Internal Server Error");

describe("when handling fails after the update was taken", () => {
  it("tells the Customer in a message, answers 200, and logs only the reason", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    bot.useModel(scripted(kolacCard()));
    bot.telegram.failNext("sendPhoto", down("sendPhoto"));

    const response = await say("koláč");

    expect(response.status).toBe(200);
    expect(shown(bot.telegram).map((s) => s.text.split("\n")[0])).toEqual(["Tady je koláč.", "Makový koláč – 35 Kč", FAILED]);
    expect(console.error).toHaveBeenCalledWith("telegram: the update failed: sendPhoto: 500 Internal Server Error");
  });

  it("says it in English to an English Telegram, as the last message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    bot.useModel(scripted(kolacCard()));
    bot.telegram.failNext("sendPhoto", down("sendPhoto"));

    const response = await say("poppy seed", tom);

    expect(response.status).toBe(200);
    expect(shown(bot.telegram).map((s) => s.text.split("\n")[0])).toEqual(["Tady je koláč.", "Poppy seed tart – CZK 35", "Something went wrong. Please try again."]);
    expect(console.error).toHaveBeenCalledWith("telegram: the update failed: sendPhoto: 500 Internal Server Error");
  });

  it("does not remember what the Customer did not get: the next message starts from the conversation as it was", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const model = bot.useModel(scripted(kolacCard(), answer({ reply: "Další." })));
    bot.telegram.failNext("sendPhoto", down("sendPhoto"));

    await say("koláč");
    await say("ne, jiný");

    expect(model.calls[1].messages.slice(2)).toEqual([{ role: "user", content: "ne, jiný" }]);
    expect(JSON.parse(model.calls[1].messages[1].content).state.open_requests).toEqual([]);
  });

  it("answers 200 also when telling the Customer fails too", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // No reply and no notice: the card is the first call, so the failure message is the first sendMessage.
    bot.useModel(scripted(answer({ reply: "", requests: [request(1, "new", "koláč", { quantity: 1 })], matches: [match(1, bot.menu.kolac, 95)] })));
    bot.telegram.failNext("sendPhoto", down("sendPhoto"));
    bot.telegram.failNext("sendMessage", down("sendMessage"));

    const response = await say("koláč");

    expect(response.status).toBe(200);
    expect(callsOf(bot.telegram, "sendMessage")).toHaveLength(1);
  });

  it("does not remember the conversation when the question cannot be sent: the next message starts from the one before", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const miss = (n: number) => answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)] });
    const model = bot.useModel(
      scripted(miss(1), miss(2), answer({ reply: "Nic.", requests: [request(3, "new", "pizza 3")], question: "Co z toho?", options: ["Sladké", "Slané"] }), answer({ reply: "Dobře." })),
    );
    await say("pizza 1");
    await say("pizza 2");
    const sendMessage = bot.telegram.sendMessage;
    bot.telegram.sendMessage = async (params) => {
      if (params.text === "Co z toho?") throw down("sendMessage");
      return sendMessage(params);
    };
    await say("pizza 3");
    bot.telegram.sendMessage = sendMessage;

    await say("pizza 4");

    expect(JSON.stringify(model.calls[3].messages)).not.toContain("pizza 3");
  });

  it("does not write to a Customer who has blocked the bot (a 403)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    bot.useModel(scripted(kolacCard()));
    bot.telegram.failNext("sendMessage", down("sendMessage", 403));

    const response = await say("koláč");

    expect(response.status).toBe(200);
    expect(callsOf(bot.telegram, "sendMessage")).toHaveLength(1);
  });

  it("logs a database failure by the database's own message: nothing of the Customer's text, the conversation or the SQL", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // The table goes while the model is being asked, so that storing the conversation (which has the text) is what fails.
    bot.useModel(
      scripted(async () => {
        await db.execute(sql`ALTER TABLE telegram_chats RENAME TO telegram_chats_away`);
        return answer({ reply: "Ano." });
      }),
    );

    try {
      await say("TAJNÝ TEXT ZÁKAZNÍKA");
    } finally {
      await db.execute(sql`ALTER TABLE telegram_chats_away RENAME TO telegram_chats`);
    }

    expect(log.mock.calls.map((call) => call.join(" "))).toEqual(['telegram: the update failed: relation "telegram_chats" does not exist']);
    expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Ano.", FAILED]);
  });
});

describe("a press that fails", () => {
  it("is answered once with the failure as its toast when it was not answered yet (the cart cannot be changed)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    bot.useModel(scripted(kolacCard()));
    await say("koláč");

    await withoutTable(db, "telegram_chats", () => press(bot.telegram, "+ 1 ks do košíku"));

    expect(toasts(bot.telegram)).toEqual([FAILED]);
    expect(shown(bot.telegram).map((s) => s.text.split("\n")[0])).toEqual(["Tady je koláč.", "Makový koláč – 35 Kč"]);
  });

  it("gets the failure as a message when it was answered already (a Product's card that cannot be sent)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await say("/menu");
    await press(bot.telegram, "Pečivo");
    bot.telegram.failNext("sendPhoto", down("sendPhoto"));

    await press(bot.telegram, "Makový koláč – 35 Kč");

    expect(toasts(bot.telegram)).toEqual([undefined, undefined]);
    expect(shown(bot.telegram).at(-1)).toEqual({ kind: "message", text: FAILED, buttons: [] });
  });

  it("gets the failure as a message when it was an option whose answer cannot be sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const miss = (n: number) => answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)] });
    bot.useModel(scripted(miss(1), miss(2), answer({ reply: "Nic.", requests: [request(3, "new", "pizza 3")], question: "Co z toho?", options: ["Sladké", "Slané"] }), answer({ reply: "Mám." })));
    await say("pizza 1");
    await say("pizza 2");
    await say("pizza 3");
    bot.telegram.failNext("sendMessage", down("sendMessage"));

    await press(bot.telegram, "Slané");

    expect(toasts(bot.telegram)).toEqual([undefined]);
    expect(shown(bot.telegram).at(-1)).toEqual({ kind: "message", text: FAILED, buttons: [] });
  });

  it("gets nothing when the Customer has blocked the bot (a 403)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await say("/menu");
    await press(bot.telegram, "Pečivo");
    await press(bot.telegram, "Makový koláč – 35 Kč");
    const before = callsOf(bot.telegram, "sendMessage").length;
    bot.telegram.failNext("sendPhoto", down("sendPhoto", 403));

    await press(bot.telegram, "Makový koláč – 35 Kč");

    expect(callsOf(bot.telegram, "sendMessage")).toHaveLength(before);
  });
});

describe("a press that Telegram no longer lets the bot answer (it is too old)", () => {
  const tooOld = () => new TelegramError("answerCallbackQuery", 400, "Bad Request: query is too old and response timeout expired or query ID is invalid");

  it("still sends a Product's card", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await say("/menu");
    await press(bot.telegram, "Pečivo");
    bot.telegram.failNext("answerCallbackQuery", tooOld());

    const response = await press(bot.telegram, "Makový koláč – 35 Kč");

    expect(response.status).toBe(200);
    expect(shown(bot.telegram).at(-1)?.kind).toBe("photo");
    expect(console.error).toHaveBeenCalledWith("telegram: a press could not be answered: answerCallbackQuery: 400 Bad Request: query is too old and response timeout expired or query ID is invalid");
  });

  it("still shows the cart, with the change", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    bot.useModel(scripted(kolacCard()));
    await say("koláč");
    bot.telegram.failNext("answerCallbackQuery", tooOld());

    await press(bot.telegram, "+ 1 ks do košíku");

    expect(shown(bot.telegram).at(-1)?.text).toBe("🛒 Košík, celkem 35 Kč\n1× Makový koláč – 35 Kč");
  });

  it("still sends the option to the assistant", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const miss = (n: number) => answer({ reply: "Nic.", requests: [request(n, "new", `pizza ${n}`)] });
    const model = bot.useModel(
      scripted(miss(1), miss(2), answer({ reply: "Nic.", requests: [request(3, "new", "pizza 3")], question: "Co z toho?", options: ["Sladké", "Slané"] }), answer({ reply: "Mám." })),
    );
    await say("pizza 1");
    await say("pizza 2");
    await say("pizza 3");
    bot.telegram.failNext("answerCallbackQuery", tooOld());

    await press(bot.telegram, "Slané");

    expect(model.calls.at(-1)?.messages.at(-1)).toEqual({ role: "user", content: "Slané" });
    expect(shown(bot.telegram).at(-1)?.text).toBe("Mám.");
  });
});
