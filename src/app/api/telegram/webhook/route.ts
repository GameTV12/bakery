import { createHash, timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { handleUpdate } from "@/telegram/bot";

// The model client gives up after 30 seconds, and the Customer must still get the answer. A voice message comes
// first: getFile and the download (10 s each) and Deepgram (15 s) can take 35 seconds before the model is asked, so 90 and not 60. The answer to Telegram
// comes after the work is done (no `after()`): Telegram sends the next update of a queue only after the previous one was
// answered, which keeps the order of the messages. The presses have a queue of their own, so a press can overlap a
// message of the same chat: nothing may rely on the order, which is why the cart changes under a lock.
export const maxDuration = 90;

/** Telegram sends the secret it was given by `setWebhook` in this header. */
const SECRET_HEADER = "x-telegram-bot-api-secret-token";

/** Compares the digests, so that the comparison takes the same time whatever the header is. A missing secret never matches. */
function secretMatches(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(header), digest(secret));
}

/**
 * The Telegram webhook: checks the secret (401, and then nothing else happens, the body is not even read), reads the
 * update (400 when it is not JSON) and hands it to the bot. Only a failure to record the update is a 500, so that
 * Telegram tries again; anything else answers 200, because a repeat would be ignored anyway.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!secretMatches(request.headers.get(SECRET_HEADER), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let update: unknown;
  try {
    update = await request.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  try {
    await handleUpdate(update);
  } catch {
    return NextResponse.json({ error: "not_recorded" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
