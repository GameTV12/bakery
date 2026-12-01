import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/db/client";
import { overrideServices, resetServices } from "@/lib/services";
import { TelegramError } from "@/lib/telegram";
import { setNow } from "@/lib/clock";
import * as route from "./route";
import { answer, scripted } from "../../../../../tests/support/assistant";
import { jana, recorded, setUpBot, shown, webhook, WEBHOOK_SECRET } from "../../../../../tests/support/telegram";

const bot = setUpBot();

describe("POST /api/telegram/webhook", () => {
  it("answers /start with the greeting and the categories", async () => {
    const response = await webhook(recorded("start"));

    expect(response.status).toBe(200);
    expect(shown(bot.telegram)).toEqual([
      {
        kind: "message",
        text: [
          "Dobrý den, jsem pomocník pekárny Bakery8. Napište mi vlastními slovy nebo pošlete hlasovou zprávu, co byste si dali, třeba „koláč s mákem a 2 rohlíky“, nebo si vyberte z nabídky. Do košíku se nic nevloží, dokud nestisknete +.",
          "Své jméno ani telefon sem prosím nepište.",
          "Bakery8 – fiktivní pekárna, demo. Nezadávejte skutečné údaje.",
        ].join("\n\n"),
        buttons: [],
      },
      { kind: "message", text: "Vyberte kategorii:", buttons: [["Pečivo"], ["Chleby"], ["Dorty"]] },
    ]);
    expect(bot.telegram.calls.every((call) => call.params.chat_id === jana.id)).toBe(true);
  });

  describe("the secret token", () => {
    type Case = [name: string, configured: string | undefined, header: string | null];
    const cases: Case[] = [
      ["no header", WEBHOOK_SECRET, null],
      ["an empty header", WEBHOOK_SECRET, ""],
      ["a wrong header", WEBHOOK_SECRET, "wrong-secret-0123456789"],
      ["a prefix of the secret", WEBHOOK_SECRET, WEBHOOK_SECRET.slice(0, -1)],
      ["the secret with a suffix", WEBHOOK_SECRET, `${WEBHOOK_SECRET}x`],
      ["the secret in other case", WEBHOOK_SECRET, WEBHOOK_SECRET.toUpperCase()],
      ["a secret that is not configured, no header", undefined, null],
      ["a secret that is not configured, an empty header", undefined, ""],
      ['a secret that is not configured, the header "undefined"', undefined, "undefined"],
      ["an empty configured secret, no header", "", null],
      ["an empty configured secret, an empty header", "", ""],
    ];

    it.each(cases)("refuses %s: 401, nothing is done, and the update is not used up", async (_name, configured, header) => {
      const model = bot.useModel(scripted());
      if (configured === undefined) vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", undefined);
      else vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", configured);
      const update = recorded("start");

      const refused = await webhook(update, { secret: header });

      expect(refused.status).toBe(401);
      expect(bot.telegram.calls).toEqual([]);
      expect(model.calls).toEqual([]);

      // The very same update, now with the right secret, is handled: the refusal had not claimed it.
      vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", WEBHOOK_SECRET);
      expect((await webhook(update)).status).toBe(200);
      expect(shown(bot.telegram)).toHaveLength(2);
    });

    it("does not even read the body of a request without the secret", async () => {
      expect((await webhook(null, { secret: null, body: "not json {" })).status).toBe(401);
    });

    it("answers 400 to a body that is not JSON, and handles nothing", async () => {
      const response = await webhook(null, { body: "not json {" });

      expect(response.status).toBe(400);
      expect(bot.telegram.calls).toEqual([]);
    });

    it("exports only POST (and the time limit): there are no other methods", () => {
      expect(Object.keys(route).sort()).toEqual(["POST", "maxDuration"]);
    });
  });

  describe("an update that comes twice", () => {
    it("is handled once: the repeat does nothing", async () => {
      const update = recorded("start");

      expect((await webhook(update)).status).toBe(200);
      const once = bot.telegram.calls.length;
      expect(once).toBe(2);
      expect((await webhook(update)).status).toBe(200);

      expect(bot.telegram.calls).toHaveLength(once);
    });

    it("is handled once also when both deliveries arrive at the same moment", async () => {
      const update = recorded("start");

      const answers = await Promise.all([webhook(update), webhook(update), webhook(update)]);

      expect(answers.map((a) => a.status)).toEqual([200, 200, 200]);
      expect(shown(bot.telegram)).toHaveLength(2);
    });

    it("sends a text message to the model once, also when both deliveries arrive at the same moment", async () => {
      const model = bot.useModel(scripted(answer({ reply: "Dobrý den." }), answer({ reply: "Dobrý den znovu." })));
      const update = recorded("text");

      await Promise.all([webhook(update), webhook(update)]);
      await webhook(update);

      expect(model.calls).toHaveLength(1);
      expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Dobrý den."]);
    });

    it("is not confused with another update: a new update id is handled", async () => {
      await webhook(recorded("start"));
      await webhook(recorded("start"));

      expect(shown(bot.telegram)).toHaveLength(4);
    });

    it("is handled again once its record is older than 48 hours (Telegram may reuse the numbers)", async () => {
      const update = recorded("start");
      await webhook(update);

      setNow("2026-12-03T09:59:00+01:00"); // 47 hours 59 minutes later
      await webhook(update);
      expect(shown(bot.telegram)).toHaveLength(2);

      setNow("2026-12-03T10:01:00+01:00"); // 48 hours 1 minute after the first
      await webhook(update);
      expect(shown(bot.telegram)).toHaveLength(4);
    });

    it("is answered with 200 and not repeated when the handling fails after it was taken", async () => {
      const update = recorded("start");
      bot.telegram.failNext("sendMessage", new TelegramError("sendMessage", 502, "Bad Gateway"));

      expect((await webhook(update)).status).toBe(200);
      const failed = bot.telegram.calls.length;
      expect((await webhook(update)).status).toBe(200);

      expect(bot.telegram.calls).toHaveLength(failed);
    });

    it("is answered with 500 when it could not be recorded, so that Telegram sends it again, and then it is handled", async () => {
      const update = recorded("start");
      const broken = {
        delete: () => {
          throw new Error("the database is down");
        },
      } as unknown as Database;
      overrideServices({ db: broken });
      vi.spyOn(console, "error").mockImplementation(() => {});

      expect((await webhook(update)).status).toBe(500);
      expect(bot.telegram.calls).toEqual([]);

      resetServices();
      overrideServices({ telegram: bot.telegram, model: scripted() });
      expect((await webhook(update)).status).toBe(200);
      expect(shown(bot.telegram)).toHaveLength(2);
    });
  });
});
