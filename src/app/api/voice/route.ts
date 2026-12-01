import { type NextRequest, NextResponse } from "next/server";
import { clientIp, rateLimit, VOICE_LIMIT } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { CLIP_MAX_BYTES } from "@/voice/limits";
import { transcribeClip } from "@/voice/transcribe";

// Deepgram's client gives up after 15 seconds; the rate limit and the upload come before it.
export const maxDuration = 60;

/** The body of every answer: the text that was heard ("" when nothing was), or why there is none. */
export type VoiceAnswer = { text: string } | { error: "rate_limited" | "too_long" | "bad_request" | "unavailable" };

// What a Customer said is personal: no cache may keep it.
function reply(body: VoiceAnswer, status = 200): NextResponse<VoiceAnswer> {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** The body, or null as soon as it is over the cap: the rest is never read. */
async function readCapped(request: NextRequest): Promise<Uint8Array | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > CLIP_MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

/**
 * Turns a voice clip into text. The body is the raw clip (WebM, MP4 or Ogg): its container and its length are read from
 * the bytes, never from a header. The order is fixed: the rate limit (429), the size from content-length (413, the body
 * is not read), the body (413 over the cap, 400 when it is empty or no clip), the length of 30 seconds (413), Deepgram (503 when it fails).
 */
export async function POST(request: NextRequest): Promise<NextResponse<VoiceAnswer>> {
  const { db, speech } = getServices();
  if (!(await rateLimit(db, "voice", clientIp(request.headers), VOICE_LIMIT)).allowed) return reply({ error: "rate_limited" }, 429);
  if (Number(request.headers.get("content-length")) > CLIP_MAX_BYTES) return reply({ error: "too_long" }, 413);

  const bytes = await readCapped(request).catch(() => new Uint8Array());
  if (bytes === null) return reply({ error: "too_long" }, 413);
  if (bytes.length === 0) return reply({ error: "bad_request" }, 400);

  const result = await transcribeClip(speech, bytes);
  switch (result.kind) {
    case "text":
      return reply({ text: result.text });
    case "empty":
      return reply({ text: "" });
    case "too_long":
      return reply({ error: "too_long" }, 413);
    case "unreadable":
      return reply({ error: "bad_request" }, 400);
    case "failed":
      return reply({ error: "unavailable" }, 503);
  }
}
