/** The fake speech client of tests and Playwright: it hears the same words in every clip, and records the clips. */

import { type Clip, type Speech, SpeechError } from "./speech";

export type FakeSpeech = Speech & {
  /** Every clip it was given, also the one that failed. */
  calls: Clip[];
  /** The next call rejects with a `SpeechError`. */
  failNext(): void;
};

export function createFakeSpeech(transcript = "koláč s mákem a 2 rohlíky"): FakeSpeech {
  const calls: Clip[] = [];
  let failing = false;
  return {
    available: true,
    calls,
    failNext() {
      failing = true;
    },
    async transcribe(clip) {
      calls.push({ bytes: new Uint8Array(clip.bytes), type: clip.type, language: clip.language, keyterms: [...clip.keyterms] });
      if (failing) {
        failing = false;
        throw new SpeechError("forced failure");
      }
      return transcript;
    },
  };
}
