/**
 * Speech to text: Deepgram Nova-3 in the language of the clip (the interface's), opted out of model improvement (`mip_opt_out`). `transcribe` gives
 * the text of a short clip ("" when nothing was heard) or rejects with a `SpeechError`. The real client posts the raw
 * clip to api.deepgram.com; the fake one (`speech-fake.ts`) serves tests and Playwright.
 *
 * The key is in a header and the transcript is what a Customer said: an error carries only its reason, never the key,
 * the URL or a word of the transcript.
 */

import type { Locale } from "@/i18n/locale";

/**
 * `language` is the interface language of the Customer: Deepgram is told it and has nothing to guess. `keyterms` are
 * words to listen for (the names of the Products); the client sends them only in a language that takes them.
 */
export type Clip = { bytes: Uint8Array; type: string; language: Locale; keyterms: readonly string[] };

export type Speech = {
  /** False without a key: the website hides the microphone and the bot says it cannot transcribe. */
  available: boolean;
  transcribe(clip: Clip): Promise<string>;
};

/** Why a clip was not transcribed: "no key", "network error", "timeout", "status 503" or "unreadable answer". */
export class SpeechError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "SpeechError";
  }
}

const LISTEN = "https://api.deepgram.com/v1/listen";
const TIMEOUT_MS = 15_000;
/** Nova-3 lists each of these as a monolingual language (Deepgram's Models & languages overview, checked 2026-12-21). */
const DEEPGRAM_LANGUAGE: Record<Locale, string> = { cs: "cs", en: "en", vi: "vi", uk: "uk", ru: "ru" };

/**
 * The languages that get keyterms. Keyterm Prompting is documented for English; for cs, vi, uk and ru it was not
 * confirmed on 2026-12-21, and a language without it may answer with an error.
 */
const KEYTERM_LANGUAGES: ReadonlySet<Locale> = new Set(["en"]);
/** Deepgram's limit of keyterms in one request. */
const MAX_KEYTERMS = 100;

function listenUrl(language: Locale, keyterms: readonly string[]): string {
  const params = new URLSearchParams({ model: "nova-3", language: DEEPGRAM_LANGUAGE[language], mip_opt_out: "true", smart_format: "true" });
  for (const term of keyterms) params.append("keyterm", term);
  return `${LISTEN}?${params}`;
}

/** The keyterms to send: none for a language without Keyterm Prompting, else each once, the first 100 in the given order. */
function keytermsFor(clip: Clip): string[] {
  return KEYTERM_LANGUAGES.has(clip.language) ? [...new Set(clip.keyterms)].slice(0, MAX_KEYTERMS) : [];
}

/** The transcript of the first alternative of the first channel, or null when the answer has no such thing. */
function transcriptOf(body: unknown): string | null {
  const alternatives = (body as { results?: { channels?: { alternatives?: unknown[] }[] } } | null)?.results?.channels?.[0]?.alternatives;
  const transcript = (alternatives?.[0] as { transcript?: unknown } | undefined)?.transcript;
  return typeof transcript === "string" ? transcript.trim() : null;
}

export function createDeepgram(
  { key }: { key: string | undefined },
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Speech {
  return {
    available: !!key,
    async transcribe(clip) {
      if (!key) throw new SpeechError("no key");
      const post = async (keyterms: readonly string[]): Promise<Response> => {
        try {
          return await fetchFn(listenUrl(clip.language, keyterms), {
            method: "POST",
            headers: { authorization: `Token ${key}`, "content-type": clip.type },
            body: clip.bytes as BodyInit,
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
        } catch (error) {
          // Not the error itself: its message may name the URL.
          throw new SpeechError(error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network error");
        }
      };
      const keyterms = keytermsFor(clip);
      let response = await post(keyterms);
      // A refused list must not cost the transcript: the same clip once more, without it.
      if (response.status === 400 && keyterms.length > 0) response = await post([]);
      if (!response.ok) throw new SpeechError(`status ${response.status}`);
      let transcript: string | null;
      try {
        transcript = transcriptOf(await response.json());
      } catch {
        transcript = null;
      }
      if (transcript === null) throw new SpeechError("unreadable answer");
      return transcript;
    },
  };
}
