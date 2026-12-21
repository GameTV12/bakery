import { afterEach, describe, expect, it, vi } from "vitest";
import { MESSAGE_MAX } from "@/assistant/fields";
import { createFakeSpeech } from "@/lib/speech-fake";
import { voiceClip as fixture } from "../../tests/support/voice";
import { CLIP_MAX_BYTES } from "./limits";
import { transcribeClip } from "./transcribe";

afterEach(() => vi.restoreAllMocks());

describe("transcribing a clip", () => {
  it.each([
    ["3s-live.webm", "audio/webm"],
    ["3s.ogg", "audio/ogg"],
    ["3s.mp4", "audio/mp4"],
    ["3s-fragmented.mp4", "audio/mp4"],
  ])("gives the text of %s, and tells Deepgram the container it measured", async (name, type) => {
    const speech = createFakeSpeech("rohlík");
    const bytes = fixture(name);

    expect(await transcribeClip(speech, bytes, "cs", [])).toEqual({ kind: "text", text: "rohlík" });

    expect(speech.calls).toEqual([{ bytes, type, language: "cs", keyterms: [] }]);
  });

  it.each(["cs", "en", "vi", "uk", "ru"] as const)("passes the language %s on to the speech client", async (language) => {
    const speech = createFakeSpeech();

    await transcribeClip(speech, fixture("3s.ogg"), language, []);

    expect(speech.calls.map((call) => call.language)).toEqual([language]);
  });

  it("passes the keyterms on to the speech client", async () => {
    const speech = createFakeSpeech();

    await transcribeClip(speech, fixture("3s.ogg"), "en", ["Rohlík", "Koláč s mákem"]);

    expect(speech.calls.map((call) => call.keyterms)).toEqual([["Rohlík", "Koláč s mákem"]]);
  });

  it("says that nothing was heard for an empty transcript", async () => {
    expect(await transcribeClip(createFakeSpeech(""), fixture("3s.ogg"), "cs", [])).toEqual({ kind: "empty" });
  });

  it("cuts a transcript to the longest message", async () => {
    const result = await transcribeClip(createFakeSpeech("a".repeat(MESSAGE_MAX + 100)), fixture("3s.ogg"), "cs", []);

    expect(result).toMatchObject({ kind: "text" });
    expect((result as { text: string }).text).toHaveLength(MESSAGE_MAX);
  });

  it.each(["31s-live.webm", "31s.ogg", "31s.mp4", "31s-fragmented.mp4"])("rejects %s as too long before any call to Deepgram", async (name) => {
    const speech = createFakeSpeech();

    expect(await transcribeClip(speech, fixture(name), "cs", [])).toEqual({ kind: "too_long" });
    expect(speech.calls).toEqual([]);
  });

  it("rejects bytes over the cap as too long, whatever they are, without reading them", async () => {
    const speech = createFakeSpeech();

    expect(await transcribeClip(speech, new Uint8Array(CLIP_MAX_BYTES + 1), "cs", [])).toEqual({ kind: "too_long" });
    expect(speech.calls).toEqual([]);
  });

  it("says unreadable for what is no clip, before any call to Deepgram", async () => {
    const speech = createFakeSpeech();

    for (const bytes of [new Uint8Array(), new TextEncoder().encode("hello"), new Uint8Array(2000)]) {
      expect(await transcribeClip(speech, bytes, "cs", [])).toEqual({ kind: "unreadable" });
    }
    expect(speech.calls).toEqual([]);
  });

  it("says failed when Deepgram fails, and logs only the reason", async () => {
    const speech = createFakeSpeech("tajný text");
    speech.failNext();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await transcribeClip(speech, fixture("3s.ogg"), "cs", [])).toEqual({ kind: "failed" });

    expect(log.mock.calls).toEqual([["voice: transcription failed: forced failure"]]);
  });

  it("says failed for a client that is not a SpeechError, and logs no message of it", async () => {
    const speech = { available: true, transcribe: async () => Promise.reject(new TypeError("fetch failed: https://x Token SECRET")) };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await transcribeClip(speech, fixture("3s.ogg"), "cs", [])).toEqual({ kind: "failed" });

    expect(JSON.stringify(log.mock.calls)).not.toContain("SECRET");
  });

  it("says failed without a key, and makes no call", async () => {
    const speech = { ...createFakeSpeech(), available: false };
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await transcribeClip(speech, fixture("3s.ogg"), "cs", [])).toEqual({ kind: "failed" });
    expect(speech.calls).toEqual([]);
  });
});
