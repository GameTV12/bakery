/** The one path of a voice clip to text, for the website's /api/voice. */

import { MESSAGE_MAX } from "@/assistant/fields";
import type { Locale } from "@/i18n/locale";
import { type Speech, SpeechError } from "@/lib/speech";
import { shorten } from "@/lib/shorten";
import { readClip } from "./duration";
import { CLIP_MAX_BYTES, CLIP_MAX_SECONDS } from "./limits";

export type Transcription =
  | { kind: "text"; text: string }
  /** Nothing was heard. */
  | { kind: "empty" }
  | { kind: "too_long" }
  /** Not a WebM, MP4 or Ogg clip with audio in it. */
  | { kind: "unreadable" }
  /** Deepgram failed, or there is no key. */
  | { kind: "failed" };

/**
 * Checks the clip (its size, its container and its measured length: nothing the client says), and only then asks
 * Deepgram, in `language`, with the `keyterms` to listen for. The text is cut to the longest message. A failure is logged by its reason alone, never by the text.
 */
export async function transcribeClip(speech: Speech, bytes: Uint8Array, language: Locale, keyterms: readonly string[]): Promise<Transcription> {
  if (bytes.length > CLIP_MAX_BYTES) return { kind: "too_long" };
  const clip = readClip(bytes);
  if (!clip) return { kind: "unreadable" };
  if (clip.seconds > CLIP_MAX_SECONDS) return { kind: "too_long" };
  try {
    if (!speech.available) throw new SpeechError("no key");
    const text = await speech.transcribe({ bytes, type: clip.type, language, keyterms });
    return text === "" ? { kind: "empty" } : { kind: "text", text: shorten(text, MESSAGE_MAX) };
  } catch (error) {
    console.error(`voice: transcription failed: ${error instanceof SpeechError ? error.message : "unknown error"}`);
    return { kind: "failed" };
  }
}
