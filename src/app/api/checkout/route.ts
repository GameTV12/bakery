import { type NextRequest, NextResponse } from "next/server";
import type { Database } from "@/db/client";
import { CART_COOKIE, CART_COOKIE_OPTIONS, cartFromCookieValue } from "@/cart/cookie";
import { LOCALE_COOKIE, resolveLocale } from "@/i18n/locale";
import { getCustomer } from "@/identity/customer";
import type { Pickup } from "@/lib/availability";
import { removeCart, serialize } from "@/lib/cart";
import { formText as text } from "@/lib/form-data";
import { CHECKOUT_LIMIT, clientIp, rateLimit } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { startCardPayment } from "@/payments/service";
import type { CardPayments } from "@/payments/stripe";
import { createReservation, type InvalidField } from "@/reservations/service";
import { currentAccount } from "@/telegram/init-data";

/** Every JSON body of this route. The checkout form reads it (a type-only import). */
export type CheckoutAnswer =
  /** `payUrl`: the Stripe page, when the Customer chose to pay by card and it could be started. */
  | { url: string; status: "confirmed" | "pending"; payUrl?: string }
  | { error: "rate_limited" | "telegram" | "turnstile" | "bad_request" | "no_cart" | "call_us" }
  | { error: "unavailable"; next: Pickup | null; productIds: number[] }
  | { error: "invalid"; fields: InvalidField[] };

function answer(body: CheckoutAnswer, status = 200): NextResponse<CheckoutAnswer> {
  return NextResponse.json(body, { status });
}

// A Route Handler is a public endpoint: every field is checked before it is used.

/** The Stripe page of a new Reservation, or undefined when it cannot be paid by card or Stripe fails. */
async function cardPage(db: Database, card: CardPayments, accessToken: string, request: NextRequest): Promise<string | undefined> {
  const locale = resolveLocale({
    cookie: request.cookies.get(LOCALE_COOKIE)?.value,
    acceptLanguage: request.headers.get("accept-language"),
  });
  try {
    const started = await startCardPayment(db, card, accessToken, locale);
    return started.kind === "redirect" ? started.url : undefined;
  } catch (error) {
    console.error(`checkout: the card payment could not be started (${error instanceof Error ? error.name : "error"})`);
    return undefined;
  }
}

/**
 * Web checkout of one cart. The order is fixed: the rate limit (429), then the init data of the Telegram Mini App, if the
 * form has any (401: it is not valid), then Turnstile (403), then the signed-in Customer of the session, then the cart
 * from the cookie, then the Reservation service. It answers with JSON: 200 with the
 * confirmation URL, 409 when the pickup no longer works (with the next one), 422 when a field is
 * wrong or the cart is too large (the Customer must phone), 400 when there is no such cart. With the field `pay=card`
 * the Reservation is created as always and its card payment is started too: the answer then has `payUrl`. When that
 * fails the answer is the ordinary one (the confirmation page has the pay button).
 */
export async function POST(request: NextRequest): Promise<NextResponse<CheckoutAnswer>> {
  const { db, turnstile, card } = getServices();
  const ip = clientIp(request.headers);

  if (!(await rateLimit(db, "checkout", ip, CHECKOUT_LIMIT)).allowed) {
    return answer({ error: "rate_limited" }, 429);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return answer({ error: "bad_request" }, 400);
  }
  // The Mini App sends the init data it was opened with. A valid one says whose Telegram account the Customer is, but a
  // phone number typed here is still not verified: the Reservation stays "web" and only carries the account.
  const initData = text(form, "initData");
  const account = initData === "" ? null : currentAccount(initData);
  if (initData !== "" && !account) return answer({ error: "telegram" }, 401);

  if (!(await turnstile.verify(text(form, "cf-turnstile-response"), ip))) {
    return answer({ error: "turnstile" }, 403);
  }

  // Valid init data says who the Customer is and the session is ignored. Otherwise a signed-in Customer (not Staff) is
  // known by the user and, after a sign-in with Telegram, the account. It is read after Turnstile: an answer that costs
  // a database round trip is not worth giving to a bot.
  const customer = account ? null : await getCustomer(request.headers);

  const state = await cartFromCookieValue(request.cookies.get(CART_COOKIE)?.value);
  const indexText = text(form, "cart");
  const cartIndex = /^\d{1,3}$/.test(indexText) ? Number(indexText) : -1;
  const cart = state.carts[cartIndex];
  if (!cart) return answer({ error: "no_cart" }, 400);

  const result = await createReservation(db, {
    channel: "web",
    telegramUserId: account?.id ?? customer?.telegramUserId ?? undefined,
    userId: customer?.userId,
    name: text(form, "name"),
    phone: text(form, "phone"),
    note: text(form, "note"),
    lines: cart.lines,
    pickup: { date: text(form, "date"), time: text(form, "time") },
  });

  switch (result.kind) {
    case "created": {
      const payUrl = text(form, "pay") === "card" ? await cardPage(db, card, result.accessToken, request) : undefined;
      const response = answer({ url: `/rezervace/${result.accessToken}`, status: result.status, ...(payUrl && { payUrl }) });
      response.cookies.set(CART_COOKIE, serialize(removeCart(state, cartIndex)), CART_COOKIE_OPTIONS);
      return response;
    }
    case "unavailable":
      return answer({ error: "unavailable", next: result.next, productIds: result.productIds }, 409);
    case "call_us":
      return answer({ error: "call_us" }, 422);
    case "invalid":
      return answer({ error: "invalid", fields: result.fields }, 422);
  }
}
