/** Browsing the menu by category with buttons: what the bot offers when the assistant cannot answer, and with /start and /menu. */

import { loadAvailabilityInput } from "@/db/availability";
import type { MenuCategory, MenuProduct } from "@/db/menu";
import { formatPrice } from "@/i18n/price";
import { earliestPickup } from "@/lib/availability";
import { now } from "@/lib/clock";
import type { InlineKeyboard } from "@/lib/telegram";
import { sendCard } from "./cards";
import type { Chat } from "./chat";
import { buttonText, KEYBOARD_BUTTONS_MAX } from "./limits";
import { pressData } from "./press";
import { send, showMessage } from "./send";

/** The last row of a category is "back". */
const PRODUCTS_PER_CATEGORY_MAX = KEYBOARD_BUTTONS_MAX - 1;

export function categoriesKeyboard(menu: MenuCategory[]): InlineKeyboard {
  return { inline_keyboard: menu.map((category) => [{ text: buttonText(category.name), callback_data: pressData.category(category.id) }]) };
}

/** The categories as one message with a button each: a new message, or the message with this id edited in place. */
export async function showCategories(chat: Chat, menu: MenuCategory[], messageId: number | null): Promise<void> {
  if (menu.length === 0) {
    await send(chat, chat.texts.emptyMenu);
    return;
  }
  await showMessage(chat, messageId, chat.texts.menu, categoriesKeyboard(menu));
}

/** The Products of a category as buttons, in the message that showed the categories; a category that is gone shows the categories. */
export async function showCategory(chat: Chat, menu: MenuCategory[], categoryId: number, messageId: number | null): Promise<void> {
  const category = menu.find((c) => c.id === categoryId);
  if (!category) {
    await showCategories(chat, menu, messageId);
    return;
  }
  const { texts, locale } = chat;
  const rows = category.products.slice(0, PRODUCTS_PER_CATEGORY_MAX).map((product) => [
    { text: buttonText(texts.product(product.name, formatPrice(product.priceMinor, locale))), callback_data: pressData.product(product.id) },
  ]);
  rows.push([{ text: buttonText(texts.back), callback_data: pressData.menu }]);
  await showMessage(chat, messageId, texts.category(category.name), { inline_keyboard: rows });
}

/**
 * The photo card of a Product chosen from the menu: when it is ready at the earliest, as on the website's menu, and a
 * "+" button, or the sentence that it cannot be reserved in the next 14 days and no button.
 */
export async function sendProduct(chat: Chat, product: MenuProduct): Promise<void> {
  const { texts, locale } = chat;
  const input = await loadAvailabilityInput(chat.db, now());
  const earliest = earliestPickup(input, [{ productId: product.id, quantity: 1 }]);
  await sendCard(chat, {
    name: product.name,
    description: product.description,
    price: formatPrice(product.priceMinor, locale),
    photo: product.photo,
    line: earliest ? texts.earliest(earliest) : texts.unavailable,
    button: earliest ? { text: texts.add(1), callback_data: pressData.add(product.id, 1) } : null,
  });
}
