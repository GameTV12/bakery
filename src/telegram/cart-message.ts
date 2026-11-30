/** The one cart message of a chat: the Products, the quantities, the line prices and the total, with a minus and a plus for each line. */

import type { MenuProduct } from "@/db/menu";
import type { Locale } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import type { CartState } from "@/lib/cart";
import type { InlineKeyboard } from "@/lib/telegram";
import { buttonText, KEYBOARD_BUTTONS_MAX, TEXT_MAX } from "./limits";
import { pressData } from "./press";
import type { BotTexts } from "./texts";

/** A line has two buttons, and the button that chooses the time is the last one. */
const LINES_WITH_BUTTONS_MAX = Math.floor((KEYBOARD_BUTTONS_MAX - 1) / 2);

/**
 * The cart as a message. The total is in the first line and the chosen pickup (if there is one) in the second, so a
 * cart that is too long and has to be cut never loses them. Buttons belong to the lines that are shown, and with the
 * last button, the one that chooses the time, there are at most 100 of them. An empty cart is a sentence without buttons.
 */
export function cartView(
  texts: BotTexts,
  locale: Locale,
  products: ReadonlyMap<number, MenuProduct>,
  cart: CartState,
): { text: string; keyboard?: InlineKeyboard } {
  // `changeCart` has dropped the lines of Products that are not in the menu, so every line has its Product.
  const lines = (cart.carts[0]?.lines ?? []).map((line) => ({ product: products.get(line.productId)!, quantity: line.quantity }));
  if (lines.length === 0) return { text: texts.cartEmpty };

  const total = lines.reduce((sum, { product, quantity }) => sum + product.priceMinor * quantity, 0);
  const pickup = cart.carts[0]?.pickup;
  let text = texts.cart(formatPrice(total, locale));
  if (pickup) text += `\n${texts.pickup(pickup)}`;
  const shown: typeof lines = [];
  for (const line of lines) {
    const row = texts.cartLine(line.quantity, line.product.name, formatPrice(line.product.priceMinor * line.quantity, locale));
    // Room is kept for the "…" that says the cart was cut.
    if (text.length + 1 + row.length > TEXT_MAX - 2) {
      text += "\n…";
      break;
    }
    text += `\n${row}`;
    shown.push(line);
  }
  return {
    text,
    keyboard: {
      inline_keyboard: [
        ...shown.slice(0, LINES_WITH_BUTTONS_MAX).map(({ product }) => [
          { text: buttonText(texts.less(product.name)), callback_data: pressData.less(product.id) },
          { text: buttonText(texts.more(product.name)), callback_data: pressData.add(product.id, 1) },
        ]),
        [{ text: buttonText(texts.pickupButton), callback_data: pressData.pickup }],
      ],
    },
  };
}
