import { useSyncExternalStore } from "react";
import type { Pickup } from "@/lib/availability";
import { add, type Cart, type CartState, parseCart, remove, serializeCart, setQuantity } from "@/lib/cart";

/**
 * The Reservation that Staff are typing in during a call: its lines and the chosen pickup, a `Cart` of `src/lib/cart.ts`.
 * It is state of this browser tab, so "+", quantities and "remove" act at once, two calls in two tabs do not mix, and nothing
 * is stored on the server before the Reservation exists. It is kept in the tab's `sessionStorage` (packed and read back by
 * the cart's `serializeCart` and `parseCart`), so a reload or a look at another Staff page (the desk's buttons are full
 * page loads) does not lose it. It holds no name, phone or note: those stay in the form and out of the storage. The chat and
 * plan routes check the draft again whenever they get it (`parseDraft`), and the Reservation service checks what is created.
 */

const KEY = "bakery8-phone-draft";
const EMPTY: Cart = { lines: [], pickup: null };

// The one draft of this tab. `current` is the snapshot React reads: it changes only when the draft does.
let current: Cart | null = null;
const listeners = new Set<() => void>();

function load(): Cart {
  try {
    const stored = parseCart(sessionStorage.getItem(KEY));
    return stored.lines.length === 0 && stored.pickup === null ? EMPTY : stored;
  } catch {
    return EMPTY; // storage that is blocked or full is no reason to break the screen
  }
}

function snapshot(): Cart {
  current ??= load();
  return current;
}

function replace(next: Cart): void {
  current = next;
  try {
    if (next === EMPTY) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, serializeCart(next));
  } catch {
    // The draft still lives in memory for this page.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Applies one of the cart's line operations to the draft (the draft is cart number 0). A cart without lines would drop
 * out of the state, but the chosen pickup stays when the last line goes.
 */
function viaCart(draft: Cart, change: (state: CartState) => CartState): Cart {
  const [next] = change({ carts: [draft] }).carts;
  return next ?? { lines: [], pickup: draft.pickup };
}

/** The ways to change the draft. They do not depend on React, so a card's action can call them. */
export const phoneDraft = {
  add: (productId: number, quantity: number) => replace(viaCart(snapshot(), (state) => add(state, productId, quantity))),
  setQuantity: (productId: number, quantity: number) =>
    replace(viaCart(snapshot(), (state) => setQuantity(state, 0, productId, quantity))),
  remove: (productId: number) => replace(viaCart(snapshot(), (state) => remove(state, 0, productId))),
  choosePickup: (pickup: Pickup) => replace({ ...snapshot(), pickup }),
  /** The draft is empty: a Reservation was created, or Staff start again. */
  clear: () => replace(EMPTY),
};

/** The draft of this tab. The server renders (and the browser hydrates) the empty draft; the stored one follows at once. */
export function usePhoneDraft(): Cart {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}
