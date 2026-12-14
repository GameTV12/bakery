import { type NextRequest, NextResponse } from "next/server";
import type { Database } from "@/db/client";
import { CART_COOKIE, CART_COOKIE_OPTIONS, cartFromCookieValue } from "@/cart/cookie";
import { LOCALE_COOKIE, resolveLocale } from "@/i18n/locale";
import { getCustomer } from "@/identity/customer";
import type { Pickup } from "@/lib/availability";
import { MAX_CARTS, removeCarts, serialize } from "@/lib/cart";
import { formText as text } from "@/lib/form-data";
import { CHECKOUT_LIMIT, clientIp, rateLimit } from "@/lib/rate-limit";
import { getServices } from "@/lib/services";
import { startCardPayment } from "@/payments/service";
import type { CardPayments } from "@/payments/stripe";
import { LAST_CHECKOUT_COOKIE, LAST_CHECKOUT_COOKIE_OPTIONS, lastCheckoutValue } from "@/reservations/last-checkout";
import { createReservations, type InvalidField } from "@/reservations/service";
import { currentAccount } from "@/telegram/init-data";

/** Every JSON body of this route. The checkout form reads it (a type-only import). */
export type CheckoutAnswer =
  /** `payUrl`: the Stripe page, when the Customer chose to pay by card and it could be started. */
  | { url: string; status: "confirmed" | "pending"; payUrl?: string }
  | { error: "rate_limited" | "telegram" | "turnstile" | "bad_request" | "no_cart" }
  /** The errors of a part carry `cart`, the cookie index of the part that failed. */
  | { error: "call_us"; cart: number }
  | { error: "unavailable"; cart: number; next: Pickup | null; productIds: number[] }
  | { error: "invalid"; cart: number; fields: InvalidField[] };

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

/** Every string value of a form field that was sent more than once (a file is not one). */
function texts(form: FormData, name: string): string[] {
  return form.getAll(name).filter((value): value is string => typeof value === "string");
}

/**
 * Web checkout of a Cart's parts, one Reservation each. The form sends one `cart` (the index in the cookie), `date` and
 * `time` per part, in part order; a request with one of each is a checkout of one part. The order is fixed: the rate limit
 * (429), then the form, then the parts (400: none, an index that is not a number or does not exist, lists of different lengths,
 * too many parts or the same part twice), then one more rate-limit hit for each part after the first (429: each Reservation
 * counts), then the init data of the Telegram Mini App, if the form has any (401: it is not valid), then Turnstile (403), then
 * the signed-in Customer of the session, then the Cart from the cookie, then the Reservation service. It answers with
 * JSON: 200 with the confirmation URL of the first Reservation, 409 when a pickup no longer works (with the next one), 422
 * when a field is wrong or a part is too large (the Customer must phone), 400 when a part is not in the Cart. The three
 * errors of a part have `cart`, its index. All the parts are reserved or none is. With one part and the field `pay=card` the
 * Reservation is created as always and its card payment is started too: the answer then has `payUrl`; when that fails the
 * answer is the ordinary one (the confirmation page has the pay button). With more parts `pay` is ignored, as one press
 * cannot go to several Stripe pages. Two or more Reservations are also remembered in the last-checkout cookie, so each of
 * their pages can link to the others.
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

  const indexTexts = texts(form, "cart");
  const dates = texts(form, "date");
  const times = texts(form, "time");
  if (indexTexts.length === 0 || indexTexts.some((t) => !/^\d{1,3}$/.test(t))) return answer({ error: "no_cart" }, 400);
  const indexes = indexTexts.map(Number);
  if (
    dates.length !== indexes.length ||
    times.length !== indexes.length ||
    indexes.length > MAX_CARTS ||
    new Set(indexes).size !== indexes.length
  ) {
    return answer({ error: "bad_request" }, 400);
  }
  // The first Reservation was counted above. A part is a Reservation, so each of the others counts too.
  for (let i = 1; i < indexes.length; i++) {
    if (!(await rateLimit(db, "checkout", ip, CHECKOUT_LIMIT)).allowed) return answer({ error: "rate_limited" }, 429);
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
  const carts = indexes.map((index) => state.carts[index]);
  if (carts.some((cart) => !cart)) return answer({ error: "no_cart" }, 400);

  const result = await createReservations(
    db,
    carts.map((cart, i) => ({
      channel: "web",
      telegramUserId: account?.id ?? customer?.telegramUserId ?? undefined,
      userId: customer?.userId,
      name: text(form, "name"),
      phone: text(form, "phone"),
      note: text(form, "note"),
      lines: cart.lines,
      pickup: { date: dates[i], time: times[i] },
    })),
  );

  switch (result.kind) {
    case "created": {
      const [first] = result.created;
      const single = result.created.length === 1;
      const payUrl = single && text(form, "pay") === "card" ? await cardPage(db, card, first.accessToken, request) : undefined;
      const response = answer({ url: `/rezervace/${first.accessToken}`, status: first.status, ...(payUrl && { payUrl }) });
      response.cookies.set(CART_COOKIE, serialize(removeCarts(state, indexes)), CART_COOKIE_OPTIONS);
      if (!single) {
        const tokens = result.created.map((created) => created.accessToken);
        response.cookies.set(LAST_CHECKOUT_COOKIE, lastCheckoutValue(tokens), LAST_CHECKOUT_COOKIE_OPTIONS);
      }
      return response;
    }
    case "failed": {
      const { result: failure } = result;
      const cart = indexes[result.index];
      switch (failure.kind) {
        case "unavailable":
          return answer({ error: "unavailable", cart, next: failure.next, productIds: failure.productIds }, 409);
        case "call_us":
          return answer({ error: "call_us", cart }, 422);
        case "invalid":
          return answer({ error: "invalid", cart, fields: failure.fields }, 422);
      }
    }
  }
}
