import { readFileSync } from "node:fs";
import path from "node:path";

/** The bytes of a recorded clip in `tests/recorded/voice/`. */
export const voiceClip = (name: string): Uint8Array => new Uint8Array(readFileSync(path.join(process.cwd(), "tests", "recorded", "voice", name)));
