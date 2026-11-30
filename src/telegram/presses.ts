/**
 * What the bot does when a button is pressed. Every press is answered exactly once, whatever it was and whatever fails:
 * a press that fails before it was answered gets the failure as its toast, one that was answered already gets it as a message.
 */

import { getMenu, type MenuProduct } from "@/db/menu";
import { add, type CartState, remove, setQuantity } from "@/lib/cart";
import { getServices } from "@/lib/services";
import { ask } from "./ask";
import { sendProduct, showCategories, showCategory } from "./browse";
import { editCartMessage, menuProducts } from "./cart";
import { type Chat, openChat, textsFor } from "./chat";
import { reason } from "./log";
import { daysPress, pickupPress, timePress } from "./pickup";
import { type Press, pressData, readPress } from "./press";
import { cancelPress } from "./reservation";
import { type Answer, answerPress, deleteQuietly, tellFailure } from "./send";
import { changeCart, takeQuestion } from "./store";
import type { Incoming } from "./update";

type PressUpdate = Extract<Incoming, { kind: "press" }>;
type CartPress = Extract<Press, { kind: "add" | "set" | "remove" | "less" }>;

/** Rejects, after telling the Customer, when the handling fails: the caller logs the reason. */
export async function handlePress(update: PressUpdate): Promise<void> {
  const press = readPress(update.data);
  if (update.chatId === null || press === null) {
    // No message to act on, or data the bot did not write: only the toast.
    await answerPress(getServices().telegram, update.callbackId, textsFor(update.language).expired);
    return;
  }
  const chat = openChat(update.chatId, update.language);
  let answered = false;
  const answer: Answer = async (toast) => {
    answered = true;
    await answerPress(chat.telegram, update.callbackId, toast);
  };
  try {
    await run(chat, update, press, answer);
  } catch (error) {
    if (answered) await tellFailure(chat, error);
    else await answer(chat.texts.failed);
    throw error;
  }
}

async function run(chat: Chat, update: PressUpdate, press: Press, answer: Answer): Promise<void> {
  switch (press.kind) {
    case "add":
    case "set":
    case "remove":
    case "less":
      await cartPress(chat, press, answer);
      return;
    case "option":
      await optionPress(chat, update, press.index, answer);
      return;
    case "menu":
    case "category":
    case "product":
      await browsePress(chat, update, press, answer);
      return;
    case "pickup":
      await pickupPress(chat, answer);
      return;
    case "days":
    case "day":
      await daysPress(chat, update.message?.messageId ?? null, press, answer);
      return;
    case "time":
      await timePress(chat, update.message?.messageId ?? null, press, answer);
      return;
    case "cancel":
      await cancelPress(chat, update.message?.messageId ?? null, press, answer);
      return;
  }
}

/** Browsing: the categories, the Products of one, a Product's card. The message that was pressed is edited in place. */
async function browsePress(chat: Chat, update: PressUpdate, press: Extract<Press, { kind: "menu" | "category" | "product" }>, answer: Answer): Promise<void> {
  const menu = await getMenu(chat.db, chat.locale);
  const messageId = update.message?.messageId ?? null;
  if (press.kind === "product") {
    const product = menu.flatMap((category) => category.products).find((p) => p.id === press.productId);
    await answer(product ? undefined : chat.texts.gone);
    if (product) await sendProduct(chat, product);
    return;
  }
  await answer();
  if (press.kind === "category") await showCategory(chat, menu, press.categoryId, messageId);
  else await showCategories(chat, menu, messageId);
}

/** The quantity of a Product in the cart (the bot has one cart), or 0. */
const quantityOf = (cart: CartState, productId: number): number => cart.carts[0]?.lines.find((line) => line.productId === productId)?.quantity ?? 0;

/** What a press does to the cart, and what the toast says. */
function changeOf(chat: Chat, press: CartPress, product: MenuProduct | undefined, cart: CartState): { cart: CartState; toast: string } {
  const { texts } = chat;
  if (!product) return { cart, toast: texts.gone };
  const inCart = (state: CartState) => texts.inCart(quantityOf(state, product.id), product.name);
  const before = quantityOf(cart, product.id);

  if (press.kind === "add") {
    const next = add(cart, product.id, press.quantity);
    return { cart: next, toast: inCart(next) };
  }
  if (before === 0) return { cart, toast: texts.notInCart };
  if (press.kind === "set") {
    const next = setQuantity(cart, 0, product.id, press.quantity);
    return { cart: next, toast: inCart(next) };
  }
  if (press.kind === "less" && before > 1) {
    const next = setQuantity(cart, 0, product.id, before - 1);
    return { cart: next, toast: inCart(next) };
  }
  return { cart: remove(cart, 0, product.id), toast: texts.removed(product.name) };
}

async function cartPress(chat: Chat, press: CartPress, answer: Answer): Promise<void> {
  // The menu is loaded before the transaction: inside it only the transaction is used.
  const products = await menuProducts(chat);
  const { toast, replaced } = await changeCart(
    chat.db,
    chat.chatId,
    new Set(products.keys()),
    (cart) => changeOf(chat, press, products.get(press.productId), cart),
    editCartMessage(chat, products),
  );
  await answer(toast);
  // The old cart message could not be edited, so there is a new one: the chat keeps one.
  if (replaced !== null) await deleteQuietly(chat, replaced);
}

/**
 * A press of one of the assistant's options. The option's text is read from the pressed message's own keyboard; when it
 * is not there (an InaccessibleMessage, a button that is not on the message) the press is expired. Only the newest
 * question can be pressed, and only once (`takeQuestion`): an older one, or a second tap, is expired. The question loses
 * its buttons, and the text goes to the assistant exactly like a typed message.
 */
async function optionPress(chat: Chat, update: PressUpdate, index: number, answer: Answer): Promise<void> {
  const pressed = update.message;
  const option = pressed?.buttons.find((button) => button.data === pressData.option(index));
  if (!pressed || pressed.text === undefined || !option || !(await takeQuestion(chat.db, chat.chatId, pressed.messageId))) {
    await answer(chat.texts.expired);
    return;
  }
  await answer();
  try {
    await chat.telegram.editMessageText({
      chat_id: chat.chatId,
      message_id: pressed.messageId,
      text: `${pressed.text}\n${chat.texts.chosen(option.text)}`,
      reply_markup: { inline_keyboard: [] },
    });
  } catch (error) {
    console.error(`telegram: the question could not be edited: ${reason(error)}`);
  }
  await ask(chat, option.text);
}
