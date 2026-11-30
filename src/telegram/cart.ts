/** The cart message of a chat: where it is shown after a change, and how it is replaced when the Customer cannot see it any more. */

import { getMenu, type MenuProduct } from "@/db/menu";
import type { CartState } from "@/lib/cart";
import { cartView } from "./cart-message";
import type { Chat } from "./chat";
import { reason } from "./log";
import { deleteQuietly, send, showMessage } from "./send";
import { changeCart } from "./store";

/** The Products of the menu in the chat's language, by id. */
export async function menuProducts(chat: Chat): Promise<Map<number, MenuProduct>> {
  const menu = await getMenu(chat.db, chat.locale);
  return new Map(menu.flatMap((category) => category.products).map((p) => [p.id, p]));
}

/**
 * Where `changeCart` shows a changed cart: the cart message is edited in place, or sent for the first time. A failure
 * is logged and changes nothing: the cart is saved, the message stays the cart message, and the next press shows the newest cart.
 */
export function editCartMessage(chat: Chat, products: ReadonlyMap<number, MenuProduct>) {
  return async (cart: CartState, messageId: number | null): Promise<number | null> => {
    const { text, keyboard } = cartView(chat.texts, chat.locale, products, cart);
    try {
      return await showMessage(chat, messageId, text, keyboard);
    } catch (error) {
      console.error(`telegram: the cart could not be shown: ${reason(error)}`);
      return messageId;
    }
  };
}

/**
 * Makes sure the Customer has a cart message that they can see: the clients of a private chat delete only the Customer's
 * own copy of a message ("clear history"), and the bot's edits then go on succeeding unseen. The cart goes into a new
 * message, which is the cart message from now on, and the old one is deleted (best effort, after the transaction; when
 * Telegram refuses to delete it, its buttons are taken away instead).
 * `/cart` always does it, also for an empty cart. `/start` does it when the cart has Products, and with an empty cart it
 * only forgets the old message, so that the next "+" sends a new one. It takes turns with the presses under the same lock.
 * When the new message cannot be sent the transaction is undone, so the old one stays the cart message, and the failure
 * is the caller's.
 */
export async function renewCartMessage(chat: Chat, command: "cart" | "start"): Promise<void> {
  const products = await menuProducts(chat);
  const { replaced } = await changeCart(
    chat.db,
    chat.chatId,
    new Set(products.keys()),
    (cart) => ({ cart, toast: "" }),
    async (cart) => {
      if (command === "start" && cart.carts.length === 0) return null;
      const { text, keyboard } = cartView(chat.texts, chat.locale, products, cart);
      return send(chat, text, keyboard);
    },
    { always: true },
  );
  if (replaced !== null) await deleteQuietly(chat, replaced);
}
