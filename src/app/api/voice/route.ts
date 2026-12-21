import { type NextRequest, NextResponse } from "next/server";
import { loadAssistantCatalog } from "@/assistant/catalog";
import { LOCALE_COOKIE, resolveLocale } from "@/i18n/locale";
import { clientIp, rateLimit, VOICE_LIMIT } from "@/lib/rate-limit";
import { declaredTooLarge, readCapped } from "@/lib/body";
import { isNotSameOrigin } from "@/lib/same-origin";
import { getServices } from "@/lib/services";
import { keytermsOf } from "@/voice/keyterms";
import { CLIP_MAX_BYTES } from "@/voice/limits";
import { transcribeClip } from "@/voice/transcribe";

// Deepgram's client gives up after 15 seconds; the rate limit and the upload come before it.
export const maxDuration = 60;

/** The body of every answer: the text that was heard ("" when nothing was), or why there is none. */
export type VoiceAnswer = { text: string } | { error: "forbidden" | "rate_limited" | "too_long" | "bad_request" | "unavailable" };

// What a Customer said is personal: no cache may keep it.
function reply(body: VoiceAnswer, status = 200): NextResponse<VoiceAnswer> {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Turns a voice clip into text, in the language of the page: the one `resolveLocale` chooses (the switcher's cookie, else
 * Accept-Language, else Czech). The body is the raw clip (WebM, MP4 or Ogg): its container and its length are read from
 * the bytes, never from a header. The order is fixed: the origin (403: a browser that says the request comes from another
 * site, so another site cannot spend our Deepgram credit through its visitors; checked before anything is counted), the rate limit (429), the size from content-length (413, the body
 * is not read), the body (413 over the cap, 400 when it is empty or no clip), the length of 30 seconds (413), Deepgram (503 when it fails).
 * Deepgram is also given the single words of the Czech names of the Products (see `keytermsOf`), in menu order, as words
 * to listen for (the client sends them for English only), so "two rohlíky and a koláč" is heard; they are read after
 * the body checks.
 */
export async function POST(request: NextRequest): Promise<NextResponse<VoiceAnswer>> {
  if (isNotSameOrigin(request)) return reply({ error: "forbidden" }, 403);

  const { db, speech } = getServices();
  if (!(await rateLimit(db, "voice", clientIp(request.headers), VOICE_LIMIT)).allowed) return reply({ error: "rate_limited" }, 429);
  if (declaredTooLarge(request, CLIP_MAX_BYTES)) return reply({ error: "too_long" }, 413);

  const bytes = await readCapped(request.body, CLIP_MAX_BYTES).catch(() => new Uint8Array());
  if (bytes === null) return reply({ error: "too_long" }, 413);
  if (bytes.length === 0) return reply({ error: "bad_request" }, 400);

  const keyterms = keytermsOf((await loadAssistantCatalog(db)).map((product) => product.name.cs));
  const result = await transcribeClip(
    speech,
    bytes,
    // No `staffArea`: only Customer pages have the microphone.
    resolveLocale({ cookie: request.cookies.get(LOCALE_COOKIE)?.value, acceptLanguage: request.headers.get("accept-language") }),
    keyterms,
  );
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
