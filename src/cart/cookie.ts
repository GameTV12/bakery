import { inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { products } from "@/db/schema";
import { type CartState, keepProducts, parse, serialize } from "@/lib/cart";
import { getServices } from "@/lib/services";

export const CART_COOKIE = "bakery8-cart";

/**
 * The cart of this request, without the lines of Products that no longer exist. The page and every
 * action read it through here, so a cart index means the same cart everywhere. Anything unreadable
 * in the cookie gives an empty cart.
 */
export async function readCart(): Promise<CartState> {
  const state = parse((await cookies()).get(CART_COOKIE)?.value);
  const ids = [...new Set(state.carts.flatMap((c) => c.lines.map((l) => l.productId)))];
  if (ids.length === 0) return state;
  const known = await getServices().db.select({ id: products.id }).from(products).where(inArray(products.id, ids));
  return keepProducts(state, new Set(known.map((p) => p.id)));
}

/** Server actions only (a Server Component cannot set cookies). Next.js re-renders the page afterwards. */
export async function writeCart(state: CartState): Promise<void> {
  (await cookies()).set(CART_COOKIE, serialize(state), {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    httpOnly: true,
    sameSite: "lax",
  });
}
