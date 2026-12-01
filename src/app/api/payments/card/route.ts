import { type NextRequest, NextResponse } from "next/server";
import { LOCALE_COOKIE, resolveLocale } from "@/i18n/locale";
import { CHECKOUT_LIMIT, clientIp, rateLimit } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { startCardPayment } from "@/payments/service";
import { isAccessToken } from "@/reservations/access-token";

/** Every JSON body of this route. The pay button reads it (a type-only import). */
export type CardPaymentAnswer = { url: string } | { error: "rate_limited" | "bad_request" | "failed" };

function answer(body: CardPaymentAnswer, status = 200): NextResponse<CardPaymentAnswer> {
  return NextResponse.json(body, { status });
}

/** The access token that a form or a JSON body carries, or null. */
async function tokenOf(request: NextRequest): Promise<string | null> {
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body: unknown = await request.json();
      const token = typeof body === "object" && body !== null ? (body as { token?: unknown }).token : undefined;
      return typeof token === "string" ? token : null;
    }
    const token = (await request.formData()).get("token");
    return typeof token === "string" ? token : null;
  } catch {
    return null;
  }
}

/**
 * "Zaplatit předem kartou" on the confirmation page. A public endpoint: the token is the proof that the Customer owns
 * the Reservation, and the number of attempts is limited like a checkout (a bucket of its own). It answers with the
 * address to go to: the Stripe page, or the confirmation page when there is nothing to pay (it is paid already, or
 * cannot be paid by card). A failure of Stripe is a 502.
 */
export async function POST(request: NextRequest): Promise<NextResponse<CardPaymentAnswer>> {
  const { db, card } = getServices();
  if (!(await rateLimit(db, "card-payment", clientIp(request.headers), CHECKOUT_LIMIT)).allowed) {
    return answer({ error: "rate_limited" }, 429);
  }
  const token = await tokenOf(request);
  if (token === null || !isAccessToken(token)) return answer({ error: "bad_request" }, 400);

  const locale = resolveLocale({
    cookie: request.cookies.get(LOCALE_COOKIE)?.value,
    acceptLanguage: request.headers.get("accept-language"),
  });
  try {
    const started = await startCardPayment(db, card, token, locale);
    return answer({ url: started.kind === "redirect" ? started.url : `/rezervace/${token.toLowerCase()}` });
  } catch (error) {
    console.error(`card payment: Stripe or the database failed (${error instanceof Error ? error.name : "error"})`);
    return answer({ error: "failed" }, 502);
  }
}
