import { describe, expect, it, vi } from "vitest";
import { LOCALES } from "@/i18n/locale";
import { createDeepgram, SpeechError } from "./speech";
import { createFakeSpeech } from "./speech-fake";

const KEY = "dg-SECRET-key-123";
const clip = { bytes: new Uint8Array([1, 2, 3, 4]), type: "audio/webm", language: "cs" as const };

const heard = (transcript: string) => ({ results: { channels: [{ alternatives: [{ transcript }] }] } });
const answer = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));
type Call = [url: string, init: RequestInit];
const firstCall = (fetchFn: ReturnType<typeof answer>) => fetchFn.mock.calls[0] as unknown as Call;
const failure = (promise: Promise<unknown>) => promise.then(() => null, (e: unknown) => e as Error);

describe("the real Deepgram client", () => {
  it("posts the raw clip to /v1/listen with Nova-3, the language of the clip and the opt-out, and gives the trimmed transcript", async () => {
    const fetchFn = answer(heard("  koláč s mákem \n"));

    const text = await createDeepgram({ key: KEY }, fetchFn).transcribe(clip);

    expect(text).toBe("koláč s mákem");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = firstCall(fetchFn);
    const parsed = new URL(url);
    expect(`${parsed.origin}${parsed.pathname}`).toBe("https://api.deepgram.com/v1/listen");
    expect(parsed.search.slice(1).split("&")).toEqual([
      "model=nova-3",
      "language=cs",
      "mip_opt_out=true",
      "smart_format=true",
    ]);
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe(`Token ${KEY}`);
    expect(headers.get("content-type")).toBe("audio/webm");
    expect(init.body).toEqual(clip.bytes);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it.each(LOCALES)("tells Deepgram the language %s, and nothing else about language", async (language) => {
    const fetchFn = answer(heard("a"));

    await createDeepgram({ key: KEY }, fetchFn).transcribe({ ...clip, language });

    expect(new URL(firstCall(fetchFn)[0]).search.slice(1).split("&")).toEqual([
      "model=nova-3",
      `language=${language}`,
      "mip_opt_out=true",
      "smart_format=true",
    ]);
  });

  it("sends the type of the clip as its content type", async () => {
    const fetchFn = answer(heard("a"));

    await createDeepgram({ key: KEY }, fetchFn).transcribe({ bytes: new Uint8Array([9]), type: "audio/mp4", language: "cs" });

    expect(new Headers(firstCall(fetchFn)[1].headers).get("content-type")).toBe("audio/mp4");
  });

  it("gives an empty transcript for a clip in which nothing was heard", async () => {
    expect(await createDeepgram({ key: KEY }, answer(heard(""))).transcribe(clip)).toBe("");
  });

  it("is available only with a key", () => {
    expect(createDeepgram({ key: KEY }).available).toBe(true);
    expect(createDeepgram({ key: undefined }).available).toBe(false);
    expect(createDeepgram({ key: "" }).available).toBe(false);
  });

  it("rejects without a key, and then sends nothing", async () => {
    const fetchFn = answer(heard("x"));

    for (const key of [undefined, ""]) {
      const error = await failure(createDeepgram({ key }, fetchFn).transcribe(clip));
      expect(error).toBeInstanceOf(SpeechError);
      expect(error?.message).toBe("no key");
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("rejects with only the reason: on a network error that names the URL, a timeout, and a status", async () => {
    const down = vi.fn(async (url: unknown) => {
      throw new TypeError(`fetch failed: ${String(url)} Token ${KEY}`);
    });
    const slow = vi.fn(async () => {
      throw new DOMException("The operation timed out", "TimeoutError");
    });

    const errors = [
      await failure(createDeepgram({ key: KEY }, down).transcribe(clip)),
      await failure(createDeepgram({ key: KEY }, slow).transcribe(clip)),
      await failure(createDeepgram({ key: KEY }, answer({ err_msg: `bad ${KEY} koláč` }, 401)).transcribe(clip)),
      await failure(createDeepgram({ key: KEY }, answer({}, 503)).transcribe(clip)),
    ];

    expect(errors.map((e) => [e?.name, e?.message])).toEqual([
      ["SpeechError", "network error"],
      ["SpeechError", "timeout"],
      ["SpeechError", "status 401"],
      ["SpeechError", "status 503"],
    ]);
    for (const error of errors) {
      expect(JSON.stringify([error?.message, error?.stack, error?.cause])).not.toMatch(/SECRET|deepgram\.com|koláč/);
    }
  });

  it.each([
    ["not JSON", () => new Response("<html>", { status: 200 })],
    ["JSON of another shape", () => Response.json({ results: {} })],
    ["no alternatives", () => Response.json({ results: { channels: [{ alternatives: [] }] } })],
    ["a transcript that is not text", () => Response.json({ results: { channels: [{ alternatives: [{ transcript: 5 }] }] } })],
  ])("rejects an answer that is %s without quoting it", async (_name, make) => {
    const error = await failure(createDeepgram({ key: KEY }, vi.fn(async () => make())).transcribe(clip));

    expect(error).toBeInstanceOf(SpeechError);
    expect(error?.message).toBe("unreadable answer");
  });
});

describe("the fake speech", () => {
  it("is available, gives its transcript, and records every clip", async () => {
    const fake = createFakeSpeech();

    expect(fake.available).toBe(true);
    expect(await fake.transcribe(clip)).toBe("koláč s mákem a 2 rohlíky");
    expect(fake.calls).toEqual([clip]);
    expect(await createFakeSpeech("rohlík").transcribe(clip)).toBe("rohlík");
  });

  it("fails the next call only, and records it", async () => {
    const fake = createFakeSpeech();
    fake.failNext();

    expect((await failure(fake.transcribe(clip)))?.message).toBe("forced failure");
    expect(await fake.transcribe(clip)).toBe("koláč s mákem a 2 rohlíky");
    expect(fake.calls).toHaveLength(2);
  });
});
