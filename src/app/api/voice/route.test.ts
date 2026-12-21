import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, rateLimitHits } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { ASSISTANT_LIMIT, rateLimit } from "@/lib/rate-limit";
import { overrideServices, resetServices } from "@/lib/services";
import { createFakeSpeech, type FakeSpeech } from "@/lib/speech-fake";
import { CLIP_MAX_BYTES } from "@/voice/limits";
import { voiceClip as fixture } from "../../../../tests/support/voice";
import { POST } from "./route";

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";
const IP = "203.0.113.9";

let speech: FakeSpeech;

beforeEach(async () => {
  setNow(NOW);
  await db.delete(rateLimitHits);
  speech = createFakeSpeech();
  overrideServices({ speech });
});

afterEach(() => {
  resetServices();
  resetClock();
  vi.restoreAllMocks();
});

function send(body: BodyInit | null, { ip = IP, type = "application/octet-stream", headers = {} }: { ip?: string; type?: string; headers?: Record<string, string> } = {}) {
  return POST(
    new NextRequest("http://localhost/api/voice", {
      method: "POST",
      body,
      headers: { "x-forwarded-for": ip, "content-type": type, ...headers },
    }),
  );
}
const clip = (name: string, options?: Parameters<typeof send>[1]) => send(fixture(name) as BodyInit, options);

describe("POST /api/voice", () => {
  it.each([
    ["3s-live.webm", "audio/webm"],
    ["3s.ogg", "audio/ogg"],
    ["3s.mp4", "audio/mp4"],
    ["3s-fragmented.mp4", "audio/mp4"],
  ])("answers the text of %s, and passes the container it found to Deepgram", async (name, type) => {
    const response = await clip(name);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ text: "koláč s mákem a 2 rohlíky" });
    expect(speech.calls.map((call) => call.type)).toEqual([type]);
    expect(speech.calls[0].bytes).toEqual(fixture(name));
  });

  it("answers an empty text when nothing was heard", async () => {
    overrideServices({ speech: createFakeSpeech("") });

    const response = await clip("3s.ogg");

    expect([response.status, await response.json()]).toEqual([200, { text: "" }]);
  });

  it("goes by the bytes, not by the content-type the client says", async () => {
    const response = await clip("3s-live.webm", { type: "audio/mp4" });

    expect(response.status).toBe(200);
    expect(speech.calls.map((call) => call.type)).toEqual(["audio/webm"]);
  });

  it.each(["31s-live.webm", "31s.ogg", "31s.mp4", "31s-fragmented.mp4"])("answers 413 for %s (31 s) and never calls Deepgram", async (name) => {
    const response = await clip(name);

    expect([response.status, await response.json()]).toEqual([413, { error: "too_long" }]);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(speech.calls).toEqual([]);
  });

  it.each(["cross-site", "same-site", "none"])(
    "answers 403 for a request that the browser says is not from this site (%s), before the rate limit, and never calls Deepgram",
    async (site) => {
      const response = await clip("3s.ogg", { headers: { "sec-fetch-site": site } });

      expect([response.status, await response.json()]).toEqual([403, { error: "forbidden" }]);
      expect(speech.calls).toEqual([]);
      expect(await db.select().from(rateLimitHits)).toEqual([]);
    },
  );

  it("answers a clip from the same origin", async () => {
    expect((await clip("3s.ogg", { headers: { "sec-fetch-site": "same-origin" } })).status).toBe(200);
  });

  it("answers 413 from the content-length alone, without reading the body", async () => {
    let pulled = false;
    // A queue of 0: the stream is pulled only when somebody reads it.
    const body = new ReadableStream<Uint8Array>(
      {
        pull() {
          pulled = true;
        },
      },
      { highWaterMark: 0 },
    );

    const response = await send(body, { headers: { "content-length": String(CLIP_MAX_BYTES + 1) } });

    expect([response.status, await response.json()]).toEqual([413, { error: "too_long" }]);
    expect(pulled).toBe(false);
    expect(speech.calls).toEqual([]);
  });

  it("answers 413 for a body over the cap that never said its length, and stops reading it", async () => {
    const chunk = new Uint8Array(256 * 1024);
    let chunks = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunks += 1;
        if (chunks > 100) controller.close();
        else controller.enqueue(chunk);
      },
    });

    const response = await send(body);

    expect(response.status).toBe(413);
    expect(chunks).toBeLessThan(20);
    expect(speech.calls).toEqual([]);
  });

  it.each([
    ["no body", () => send(null)],
    ["an empty body", () => send(new Uint8Array())],
    ["garbage with a content-type that says audio", () => send(new Uint8Array(3000).fill(7), { type: "audio/webm" })],
    ["a text", () => send("RIFF....WAVE", { type: "audio/wav" })],
  ])("answers 400 for %s", async (_name, make) => {
    const response = await make();

    expect([response.status, await response.json()]).toEqual([400, { error: "bad_request" }]);
    expect(speech.calls).toEqual([]);
  });

  it("answers 503 when Deepgram fails, and logs nothing but the reason", async () => {
    speech.failNext();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await clip("3s.ogg");

    expect([response.status, await response.json()]).toEqual([503, { error: "unavailable" }]);
    expect(log.mock.calls).toEqual([["voice: transcription failed: forced failure"]]);
  });

  it("answers 503 without a Deepgram key", async () => {
    overrideServices({ speech: { ...createFakeSpeech(), available: false } });
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect((await clip("3s.ogg")).status).toBe(503);
  });

  describe("the keyterms", () => {
    afterEach(async () => {
      await db.delete(products);
      await db.delete(categories);
    });

    it("are the single words of the Czech names of the Products in menu order, whatever the language", async () => {
      const [cakes, bread] = await db
        .insert(categories)
        .values([
          { slug: "dorty", name: { cs: "Dorty" }, sortOrder: 2 },
          { slug: "pecivo", name: { cs: "Pečivo" }, sortOrder: 1 },
        ])
        .returning();
      const description = { cs: "Popis." };
      await db.insert(products).values([
        { slug: "dort", categoryId: cakes.id, name: { cs: "Čokoládový dort", en: "Chocolate cake" }, description, priceMinor: 90000, sortOrder: 1 },
        { slug: "kolac", categoryId: bread.id, name: { cs: "Koláč s mákem", en: "Poppy seed tart" }, description, priceMinor: 3500, sortOrder: 2 },
        { slug: "rohlik", categoryId: bread.id, name: { cs: "Rohlík" }, description, priceMinor: 450, sortOrder: 1 },
      ]);

      expect((await clip("3s.ogg", { headers: { cookie: "bakery8-locale=en" } })).status).toBe(200);

      expect(speech.calls.map((call) => call.keyterms)).toEqual([["rohlík", "koláč", "mákem", "čokoládový", "dort"]]);
    });

    it("are an empty list without Products", async () => {
      await clip("3s.ogg");

      expect(speech.calls.map((call) => call.keyterms)).toEqual([[]]);
    });
  });

  describe("the language of the clip", () => {
    const language = async (headers: Record<string, string>) => {
      expect((await clip("3s.ogg", { headers })).status).toBe(200);
      return speech.calls.map((call) => call.language);
    };

    it("is the switcher's cookie", async () => {
      expect(await language({ cookie: "bakery8-locale=vi" })).toEqual(["vi"]);
    });

    it("is the best supported language of Accept-Language without a cookie", async () => {
      expect(await language({ "accept-language": "uk-UA,uk;q=0.9,en;q=0.8" })).toEqual(["uk"]);
    });

    it("is Czech for a Slovak browser, as on the page", async () => {
      expect(await language({ "accept-language": "sk" })).toEqual(["cs"]);
    });

    it("goes by Accept-Language when the cookie is no language", async () => {
      expect(await language({ cookie: "bakery8-locale=xx", "accept-language": "ru" })).toEqual(["ru"]);
    });

    it("takes a valid cookie over Accept-Language", async () => {
      expect(await language({ cookie: "bakery8-locale=en", "accept-language": "ru" })).toEqual(["en"]);
    });

    it("is Czech with neither", async () => {
      expect(await language({})).toEqual(["cs"]);
    });
  });

  describe("the limit of 5 clips per minute per IP", () => {
    it("answers 429 for the 6th clip within a minute, and works again when the window has slid open", async () => {
      for (let i = 0; i < 5; i++) expect((await clip("3s.ogg")).status).toBe(200);

      const refused = await clip("3s.ogg");
      expect([refused.status, await refused.json()]).toEqual([429, { error: "rate_limited" }]);
      expect(refused.headers.get("cache-control")).toBe("no-store");
      expect(speech.calls).toHaveLength(5);

      setNow("2026-12-01T10:00:59+01:00");
      expect((await clip("3s.ogg")).status).toBe(429);
      setNow("2026-12-01T10:01:01+01:00");
      expect((await clip("3s.ogg")).status).toBe(200);
    });

    it("counts a clip that is too long, and answers 429 before looking at the body", async () => {
      for (let i = 0; i < 5; i++) expect((await clip("31s.ogg")).status).toBe(413);

      expect((await send(new Uint8Array(CLIP_MAX_BYTES + 1), { headers: { "content-length": String(CLIP_MAX_BYTES + 1) } })).status).toBe(429);
    });

    it("leaves another IP alone", async () => {
      for (let i = 0; i < 6; i++) await clip("3s.ogg");

      expect((await clip("3s.ogg", { ip: "198.51.100.4" })).status).toBe(200);
    });

    it("is a bucket of its own: the assistant's messages from the same IP do not use it up", async () => {
      for (let i = 0; i < ASSISTANT_LIMIT.limit; i++) await rateLimit(db, "assistant", IP, ASSISTANT_LIMIT);

      for (let i = 0; i < 5; i++) expect((await clip("3s.ogg")).status).toBe(200);
      expect((await clip("3s.ogg")).status).toBe(429);
    });

    it("is a bucket of its own: the clips of an IP that used it up do not use up the assistant's", async () => {
      for (let i = 0; i < 6; i++) await clip("3s.ogg");

      expect((await clip("3s.ogg")).status).toBe(429);
      expect((await rateLimit(db, "assistant", IP, ASSISTANT_LIMIT)).allowed).toBe(true);
    });
  });
});
