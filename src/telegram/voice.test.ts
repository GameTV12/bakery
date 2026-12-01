import { beforeEach, describe, expect, it, vi } from "vitest";
import { overrideServices } from "@/lib/services";
import { createFakeSpeech, type FakeSpeech } from "@/lib/speech-fake";
import { TelegramError } from "@/lib/telegram";
import { CLIP_MAX_BYTES } from "@/voice/limits";
import { answer, match, request, scripted } from "../../tests/support/assistant";
import { voiceClip as clip } from "../../tests/support/voice";
import { callsOf, jana, recorded, setUpBot, shown, tom, voiceFrom, webhook } from "../../tests/support/telegram";

const bot = setUpBot();

const TRANSCRIPT = "koláč s mákem a 2 rohlíky";
const FAILED = "Hlasovou zprávu teď nedokážu přepsat. Napište mi prosím, co byste si dali.";

let speech: FakeSpeech;
beforeEach(() => {
  speech = createFakeSpeech(TRANSCRIPT);
  overrideServices({ speech });
});

/** Jana sends a voice message that has this clip. */
const sendVoice = (name = "3s.ogg", who = jana, claims?: Parameters<typeof voiceFrom>[3]) => webhook(voiceFrom(bot.telegram, clip(name), who, claims));

describe("a voice message", () => {
  it("is answered with what the bot heard as a message of its own, and then with the cards of the assistant, in order", async () => {
    const model = bot.useModel(
      scripted(
        answer({
          reply: "Tady je, co jsem našel.",
          requests: [request(1, "new", "koláč s mákem", { quantity: 1 }), request(2, "new", "rohlíky", { quantity: 2 })],
          matches: [match(1, bot.menu.kolac, 95), match(2, bot.menu.rohlik, 95)],
        }),
      ),
    );

    const response = await sendVoice();

    expect(response.status).toBe(200);
    const sent = shown(bot.telegram);
    expect(sent.map((s) => [s.kind, s.text.split("\n")[0]])).toEqual([
      ["message", `Rozumím: ${TRANSCRIPT}`],
      ["message", "Tady je, co jsem našel."],
      ["photo", "Makový koláč – 35 Kč"],
      ["photo", "Rohlík – 4,50 Kč"],
    ]);
    expect(sent[0].buttons).toEqual([]);
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0].messages.at(-1)).toEqual({ role: "user", content: TRANSCRIPT });
    expect(speech.calls).toEqual([{ bytes: clip("3s.ogg"), type: "audio/ogg" }]);
  });

  it("shows the typing action, fetches the file by its id, and downloads it by the path Telegram gave", async () => {
    bot.useModel(scripted(answer()));
    const update = voiceFrom(bot.telegram, clip("3s.ogg"));

    await webhook(update);

    const methods = bot.telegram.calls.map((c) => c.method);
    expect(methods.slice(0, 4)).toEqual(["sendChatAction", "getFile", "downloadFile", "sendMessage"]);
    expect(callsOf(bot.telegram, "getFile")[0].params).toEqual({ file_id: update.message.voice.file_id });
    expect(callsOf(bot.telegram, "downloadFile")[0].params).toEqual({ file_path: `voice/${update.message.voice.file_id}.oga` });
  });

  it("goes to the model as the Customer's own text, with the phone number in it masked first", async () => {
    speech = createFakeSpeech("můj telefon je 602 123 456 a chci rohlík");
    overrideServices({ speech });
    const model = bot.useModel(scripted(answer({ reply: "Ano." })));

    await sendVoice();

    expect(model.calls[0].messages.at(-1)).toEqual({ role: "user", content: "můj telefon je [phone] a chci rohlík" });
    expect(JSON.stringify(model.calls)).not.toContain("602");
  });

  it("is never a command: a transcript of /menu goes to the model", async () => {
    speech = createFakeSpeech("/menu");
    overrideServices({ speech });
    const model = bot.useModel(scripted(answer({ reply: "Tady je menu." })));

    await sendVoice();

    expect(model.calls).toHaveLength(1);
    expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Rozumím: /menu", "Tady je menu."]);
  });

  it("is handled once, also when Telegram sends the update again", async () => {
    const model = bot.useModel(scripted(answer({ reply: "Ano." }), answer({ reply: "Podruhé." })));
    const update = voiceFrom(bot.telegram, clip("3s.ogg"));

    await webhook(update);
    await webhook(update);

    expect(speech.calls).toHaveLength(1);
    expect(model.calls).toHaveLength(1);
    expect(shown(bot.telegram)).toHaveLength(2);
  });

  it("is answered in the language of the Customer's Telegram", async () => {
    bot.useModel(scripted(answer({ reply: "Sure." })));

    await sendVoice("3s.ogg", tom);

    expect(shown(bot.telegram)[0].text).toBe(`I understood: ${TRANSCRIPT}`);
  });

  describe("that is too long", () => {
    it("is refused by its claimed duration of 31 s before any limit, download or call to Deepgram, and does not count", async () => {
      for (let i = 0; i < 8; i++) await sendVoice("3s.ogg", jana, { duration: 31 });

      expect(shown(bot.telegram).map((s) => s.text)).toEqual(Array(8).fill("Hlasová zpráva je moc dlouhá, namluvte prosím nejvýše 30 sekund."));
      expect(callsOf(bot.telegram, "getFile")).toEqual([]);
      expect(callsOf(bot.telegram, "downloadFile")).toEqual([]);
      expect(speech.calls).toEqual([]);
      // All five clips that are allowed are still allowed.
      bot.useModel(scripted(...Array.from({ length: 5 }, () => answer({ reply: "Ano." }))));
      for (let i = 0; i < 5; i++) await sendVoice();
      expect(shown(bot.telegram).filter((s) => s.text === "Ano.")).toHaveLength(5);
    });

    it("is refused by its claimed size over the cap in the same way", async () => {
      await sendVoice("3s.ogg", jana, { fileSize: CLIP_MAX_BYTES + 1 });

      expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Hlasová zpráva je moc dlouhá, namluvte prosím nejvýše 30 sekund."]);
      expect(callsOf(bot.telegram, "getFile")).toEqual([]);
    });

    it("is refused when the clip really runs 31 s although the message claims 3, and Deepgram is not called", async () => {
      await sendVoice("31s.ogg", jana, { duration: 3, fileSize: 100 });

      expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Hlasová zpráva je moc dlouhá, namluvte prosím nejvýše 30 sekund."]);
      expect(speech.calls).toEqual([]);
    });

    it("is refused when the file is over the cap although the message claims a small size", async () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const big = new Uint8Array(CLIP_MAX_BYTES + 1);
      big.set(clip("3s.ogg"));

      await webhook(voiceFrom(bot.telegram, big, jana, { fileSize: 100 }));

      expect(speech.calls).toEqual([]);
      expect(shown(bot.telegram).map((s) => s.text)).toEqual([FAILED]);
      expect(log.mock.calls).toEqual([["voice: the clip could not be downloaded: downloadFile: 0 file too big"]]);
    });
  });

  it("is answered 'too many messages' from the 6th clip in a minute, with no download and no call to Deepgram", async () => {
    bot.useModel(scripted(...Array.from({ length: 5 }, () => answer({ reply: "Ano." }))));
    for (let i = 0; i < 5; i++) await sendVoice();
    const before = [callsOf(bot.telegram, "getFile").length, speech.calls.length];

    await sendVoice();

    expect(before).toEqual([5, 5]);
    expect(shown(bot.telegram).at(-1)?.text).toBe("Příliš mnoho zpráv. Zkuste to prosím za chvíli.");
    expect([callsOf(bot.telegram, "getFile").length, speech.calls.length]).toEqual([5, 5]);
  });

  it("counts the clips of each chat on their own", async () => {
    bot.useModel(scripted(...Array.from({ length: 7 }, () => answer({ reply: "Ano." }))));
    for (let i = 0; i < 6; i++) await sendVoice("3s.ogg", jana);

    await sendVoice("3s.ogg", tom);

    expect(shown(bot.telegram).at(-1)?.text).toBe("Ano.");
  });

  describe("when it cannot be understood", () => {
    it("says so when nothing was heard, and asks nobody", async () => {
      speech = createFakeSpeech("");
      overrideServices({ speech });
      const model = bot.useModel(scripted(answer()));

      await sendVoice();

      expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Nerozuměl jsem. Zkuste to prosím znovu, nebo napište, co byste si dali."]);
      expect(model.calls).toEqual([]);
    });

    it("says so for a file that is no clip, before any call to Deepgram", async () => {
      await webhook(voiceFrom(bot.telegram, new TextEncoder().encode("this is not audio at all, only a lie")));

      expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Nerozuměl jsem. Zkuste to prosím znovu, nebo napište, co byste si dali."]);
      expect(speech.calls).toEqual([]);
    });
  });

  describe("when something fails", () => {
    it("says it cannot transcribe when Deepgram fails, logs the reason only, and asks nobody", async () => {
      speech.failNext();
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const model = bot.useModel(scripted(answer()));

      await sendVoice();

      expect(shown(bot.telegram).map((s) => s.text)).toEqual([FAILED]);
      expect(model.calls).toEqual([]);
      expect(log.mock.calls).toEqual([["voice: transcription failed: forced failure"]]);
    });

    it("says the same without a Deepgram key, and does not even download the clip", async () => {
      overrideServices({ speech: { ...createFakeSpeech(), available: false } });

      await sendVoice();

      expect(shown(bot.telegram).map((s) => s.text)).toEqual([FAILED]);
      expect(callsOf(bot.telegram, "downloadFile")).toEqual([]);
    });

    it.each([
      ["getFile", new TelegramError("getFile", 400, "Bad Request: file is too big")],
      ["downloadFile", new TelegramError("downloadFile", 0, "network error")],
    ] as const)("says the same when %s fails, and logs why", async (method, error) => {
      bot.telegram.failNext(method, error);
      const log = vi.spyOn(console, "error").mockImplementation(() => {});

      await sendVoice();

      expect(shown(bot.telegram).map((s) => s.text)).toEqual([FAILED]);
      expect(speech.calls).toEqual([]);
      expect(log.mock.calls).toEqual([[`voice: the clip could not be downloaded: ${error.message}`]]);
    });

    it("says the same for a file that Telegram gave no path for", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(bot.telegram, "getFile").mockResolvedValue({});

      await sendVoice();

      expect(shown(bot.telegram).map((s) => s.text)).toEqual([FAILED]);
    });

    it("shows what it heard and then says the assistant is overloaded, with the categories, when the assistant fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      bot.useModel(scripted(new Error("down")));

      await sendVoice();

      const sent = shown(bot.telegram);
      expect(sent.map((s) => s.text)).toEqual([`Rozumím: ${TRANSCRIPT}`, "AI pomocník je teď přetížený, vyberte prosím z menu"]);
      expect(sent[1].buttons.length).toBeGreaterThan(0);
    });
  });

  it("with a shape that is not a voice message (no file id) is an update of the text-only kind", async () => {
    const update = recorded("voice", (u) => delete u.message.voice.file_id);

    await webhook(update);

    expect(shown(bot.telegram).map((s) => s.text)).toEqual(["Rozumím jen textu a hlasovým zprávám. Napište nebo namluvte mi prosím, co byste si dali."]);
    expect(speech.calls).toEqual([]);
  });
});
