/**
 * The cart's state: pure functions on plain data. The cart lives in a cookie (see src/cart/), so
 * everything here is immutable and `parse` never trusts what it reads.
 *
 * The state is a list of carts: one, or more after a split. Each cart becomes one Reservation
 * (ticket 06) and has its own chosen pickup, or none yet (then the earliest time is the default).
 */

import type { CartLine, Pickup } from "./availability";

export type Cart = { lines: CartLine[]; pickup: Pickup | null };
export type CartState = { carts: Cart[] };

export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 100;
/** The most parts a Cart holds. */
export const MAX_CARTS = 10;

export function emptyCart(): CartState {
  return { carts: [] };
}

/** A quantity as a cart holds it: a whole number from 1 to 100. */
export function clampQuantity(quantity: number): number {
  return Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, Math.trunc(quantity)));
}

/** Replaces one cart, and drops carts that end up without lines. */
function withCart(state: CartState, index: number, change: (cart: Cart) => Cart): CartState {
  if (!state.carts[index]) return state;
  const carts = state.carts.map((cart, i) => (i === index ? change(cart) : cart));
  return { carts: carts.filter((cart) => cart.lines.length > 0) };
}

/** Adds pieces (one by default, 1 to 100) to the first cart: a new line, or more pieces on the existing line. */
export function add(state: CartState, productId: number, quantity = MIN_QUANTITY): CartState {
  const pieces = clampQuantity(quantity);
  if (state.carts.length === 0) return { carts: [{ lines: [{ productId, quantity: pieces }], pickup: null }] };
  return withCart(state, 0, (cart) => {
    const existing = cart.lines.find((l) => l.productId === productId);
    const lines = existing
      ? cart.lines.map((l) => (l === existing ? { ...l, quantity: clampQuantity(l.quantity + pieces) } : l))
      : [...cart.lines, { productId, quantity: pieces }];
    return { ...cart, lines };
  });
}

export function setQuantity(state: CartState, cartIndex: number, productId: number, quantity: number): CartState {
  return withCart(state, cartIndex, (cart) => ({
    ...cart,
    lines: cart.lines.map((l) => (l.productId === productId ? { ...l, quantity: clampQuantity(quantity) } : l)),
  }));
}

/** Removes a line. A cart that becomes empty disappears. */
export function remove(state: CartState, cartIndex: number, productId: number): CartState {
  return withCart(state, cartIndex, (cart) => ({
    ...cart,
    lines: cart.lines.filter((l) => l.productId !== productId),
  }));
}

/** Removes whole carts: the ones that have just been reserved. An index that is not there is ignored. */
export function removeCarts(state: CartState, cartIndexes: readonly number[]): CartState {
  return { carts: state.carts.filter((_, i) => !cartIndexes.includes(i)) };
}

export function choosePickup(state: CartState, cartIndex: number, pickup: Pickup): CartState {
  return withCart(state, cartIndex, (cart) => ({ ...cart, pickup }));
}

/** Replaces a cart by two, in its place. Neither keeps a chosen pickup: each starts from its own earliest time. */
export function split(state: CartState, cartIndex: number, sooner: CartLine[], later: CartLine[]): CartState {
  if (!state.carts[cartIndex]) return state;
  const carts = state.carts.flatMap((cart, i) =>
    i === cartIndex
      ? [
          { lines: sooner, pickup: null },
          { lines: later, pickup: null },
        ]
      : [cart],
  );
  return { carts };
}

/** Drops the lines of Products that are not in `known` (removed from the menu since the cookie was set), and carts that end up empty. */
export function keepProducts(state: CartState, known: ReadonlySet<number>): CartState {
  return {
    carts: state.carts
      .map((cart) => ({ ...cart, lines: cart.lines.filter((l) => known.has(l.productId)) }))
      .filter((cart) => cart.lines.length > 0),
  };
}

/** All pieces in all carts. */
export function pieceCount(state: CartState): number {
  return state.carts.reduce((sum, cart) => sum + cart.lines.reduce((s, l) => s + l.quantity, 0), 0);
}

/** The price of a list of lines, in haléře. A Product that is not in `products` (removed from the menu) counts as 0. */
export function linesTotal(lines: readonly CartLine[], products: ReadonlyMap<number, { priceMinor: number }>): number {
  return lines.reduce((sum, l) => sum + (products.get(l.productId)?.priceMinor ?? 0) * l.quantity, 0);
}

// The cookie holds {"c":[{"l":[[productId, quantity], ...],"p":["YYYY-MM-DD","HH:mm"] | null}]}.
// It is short on purpose: a cookie is limited to about 4 KB.

/** One cart as the cookie packs it. */
function pack(cart: Cart) {
  return {
    l: cart.lines.map((l) => [l.productId, l.quantity]),
    p: cart.pickup ? [cart.pickup.date, cart.pickup.time] : null,
  };
}

export function serialize(state: CartState): string {
  return JSON.stringify({ c: state.carts.map(pack) });
}

/** One cart as text, packed the way the cookie packs each of its carts (Staff phone entry keeps its draft this way). */
export function serializeCart(cart: Cart): string {
  return JSON.stringify(pack(cart));
}

/** The largest Product id: the bound of a Postgres integer, so an id from a cookie never makes a query fail. */
export const PRODUCT_ID_MAX = 2_147_483_647;

function parseLines(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  const lines: CartLine[] = [];
  const seen = new Set<number>();
  for (const item of raw) {
    if (!Array.isArray(item)) continue;
    const [productId, quantity] = item;
    if (!Number.isSafeInteger(productId) || productId < 1 || productId > PRODUCT_ID_MAX || !Number.isInteger(quantity)) continue;
    if (seen.has(productId)) continue;
    seen.add(productId);
    lines.push({ productId, quantity: clampQuantity(quantity) });
  }
  return lines;
}

/** One packed cart, read without trusting it: invalid lines and a pickup that is not a date and a time are dropped. */
function unpack(raw: unknown): Cart {
  const packed = (raw ?? {}) as { l?: unknown; p?: unknown };
  return { lines: parseLines(packed.l), pickup: parsePickup(packed.p) };
}

function parsePickup(raw: unknown): Pickup | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const [date, time] = raw;
  if (typeof date !== "string" || typeof time !== "string") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  return { date, time };
}

/** Reads the cookie's value. Anything that is not a valid cart gives an empty state, and invalid parts are dropped. */
export function parse(raw: string | null | undefined): CartState {
  if (!raw) return emptyCart();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return emptyCart();
  }
  const carts = (data as { c?: unknown } | null)?.c;
  if (!Array.isArray(carts)) return emptyCart();
  return {
    carts: carts
      .slice(0, MAX_CARTS)
      .map(unpack)
      .filter((cart) => cart.lines.length > 0),
  };
}

/**
 * Reads the text of `serializeCart`. Unlike a cookie, it is one cart that may have no lines, and then it keeps its
 * pickup. Anything that cannot be read gives an empty cart.
 */
export function parseCart(raw: string | null | undefined): Cart {
  if (!raw) return { lines: [], pickup: null };
  try {
    return unpack(JSON.parse(raw));
  } catch {
    return { lines: [], pickup: null };
  }
}

/** The pieces of one Product over all parts. */
export function productPieces(state: CartState, productId: number): number {
  return state.carts.reduce((sum, cart) => sum + (cart.lines.find((l) => l.productId === productId)?.quantity ?? 0), 0);
}

/** The last part that holds the Product, with its pieces there: where the card's "−" takes one piece from. Null when it is in no part. */
export function lastLineOf(state: CartState, productId: number): { cart: number; quantity: number } | null {
  for (let cart = state.carts.length - 1; cart >= 0; cart--) {
    const line = state.carts[cart].lines.find((l) => l.productId === productId);
    if (line) return { cart, quantity: line.quantity };
  }
  return null;
}
