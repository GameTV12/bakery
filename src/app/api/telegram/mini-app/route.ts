import { type NextRequest, NextResponse } from "next/server";
import { readJsonCapped } from "@/lib/body";
import { getServices } from "@/lib/services";
import { customerName } from "@/telegram/contact";
import { currentAccount } from "@/telegram/init-data";
import { verifiedPhone } from "@/telegram/mini-app";

export type MiniAppAnswer = { name: string; phone: string | null } | { error: "unauthorized" };

// Personal data: no cache may keep it.
function answer<T extends MiniAppAnswer | { error: "bad_request" | "too_large" }>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** The most that a body may be: the init data is about 1 KB and `readInitData` refuses more than 4 KB. */
const BODY_MAX_BYTES = 16 * 1024;

/**
 * The Mini App asks who its Customer is: it sends the init data that Telegram gave the page, and gets the name of the
 * Telegram account and the phone it has shared with the bot (null if none). 401 for init data that is not valid, 400 for
 * a body that is not a JSON object, 413 for a body over 16 KB (it has no login and no
 * rate limit, so nothing is parsed before the size is known). A Route Handler is a public endpoint: the init data is checked here, and again at checkout.
 */
export async function POST(request: NextRequest): Promise<NextResponse<MiniAppAnswer | { error: "bad_request" | "too_large" }>> {
  const read = await readJsonCapped(request, BODY_MAX_BYTES);
  if (read.kind === "too_large") return answer({ error: "too_large" }, 413);
  if (read.kind === "invalid") return answer({ error: "bad_request" }, 400);
  const body = read.json;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return answer({ error: "bad_request" }, 400);
  }

  const { initData } = body as { initData?: unknown };
  const account = typeof initData === "string" ? currentAccount(initData) : null;
  if (!account) return answer({ error: "unauthorized" }, 401);

  const phone = await verifiedPhone(getServices().db, account.id);
  return answer({ name: customerName(account.firstName, account.lastName), phone });
}
