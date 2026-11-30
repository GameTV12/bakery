import type { NextRequest, NextResponse } from "next/server";
import { answerChat, type ChatAnswer } from "@/assistant/chat";
import { CART_COOKIE, cartFromCookieValue } from "@/cart/cookie";
import { LOCALE_COOKIE, resolveLocale } from "@/i18n/locale";

// The model client gives up after 30 seconds, and the Customer must still get the reply.
export const maxDuration = 60;

/**
 * One message of the web chat: the shared chat handler (`src/assistant/chat.ts`) with the page's language and
 * the cart from the Customer's cookie. The chat never changes the cart: only the Customer's click on a card does.
 */
export async function POST(request: NextRequest): Promise<NextResponse<ChatAnswer>> {
  return answerChat(request, {
    bucket: "assistant",
    locale: resolveLocale({
      cookie: request.cookies.get(LOCALE_COOKIE)?.value,
      acceptLanguage: request.headers.get("accept-language"),
    }),
    carts: async () => (await cartFromCookieValue(request.cookies.get(CART_COOKIE)?.value)).carts,
  });
}
