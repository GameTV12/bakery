import { inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { products } from "@/db/schema";
import { type CartState, keepProducts, parse, serialize } from "@/lib/cart";
import { sameSiteOptions } from "@/lib/cookie-options";
import { getServices } from "@/lib/services";

export const CART_COOKIE = "bakery8-cart";

/** The cookie's options, for the server actions and for the checkout route (which sets it on its own response). */
export const CART_COOKIE_OPTIONS = {
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
  httpOnly: true,
  ...sameSiteOptions(),
} as const;

/**
 * The cart in a cookie's raw value, without the lines of Products that no longer exist. Anything
 * unreadable gives an empty cart. A cart index means the same cart everywhere because the page, the
 * actions and the checkout route all read the cart through here.
 */
export async function cartFromCookieValue(raw: string | null | undefined): Promise<CartState> {
  const state = parse(raw);
  const ids = [...new Set(state.carts.flatMap((c) => c.lines.map((l) => l.productId)))];
  if (ids.length === 0) return state;
  const known = await getServices().db.select({ id: products.id }).from(products).where(inArray(products.id, ids));
  return keepProducts(state, new Set(known.map((p) => p.id)));
}

/** The cart of this request, for Server Components and server actions. */
export async function readCart(): Promise<CartState> {
  return cartFromCookieValue((await cookies()).get(CART_COOKIE)?.value);
}

/** Server actions only (a Server Component cannot set cookies). Next.js re-renders the page afterwards. */
export async function writeCart(state: CartState): Promise<void> {
  (await cookies()).set(CART_COOKIE, serialize(state), CART_COOKIE_OPTIONS);
}
