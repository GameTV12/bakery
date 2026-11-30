/**
 * Choosing the pickup in the chat: the days on which the whole cart can be picked up, the times of one day, and the time
 * that is chosen. Only what fits is offered (`fittingTimes`), but a press comes back from outside and the shop moves on,
 * so a time is checked again under the lock when it is chosen, and a day or a time that is no longer there shows the days.
 */

import { loadAvailabilityInput } from "@/db/availability";
import { type AvailabilityInput, bookableDates, type CartLine, fittingTimes } from "@/lib/availability";
import { choosePickup, keepProducts } from "@/lib/cart";
import { now } from "@/lib/clock";
import type { InlineKeyboard } from "@/lib/telegram";
import { editCartMessage, menuProducts } from "./cart";
import type { Chat } from "./chat";
import { buttonText } from "./limits";
import { type Press, pressData } from "./press";
import { type Answer, deleteQuietly, send, showMessage } from "./send";
import { changeCart, loadChat } from "./store";

/** The buttons in a row of times. */
const TIMES_PER_ROW = 4;

type View = { text: string; keyboard?: InlineKeyboard };

/** What the pickup is chosen for: the availability as of now and the lines of the cart. */
export type PickupInput = { input: AvailabilityInput; lines: CartLine[] };

/**
 * Reads what a view of days or times needs, outside of any transaction: the Products that have left the menu are
 * not counted, as the cart message does not show them. Null for a cart with nothing in it.
 */
export async function loadPickupInput(chat: Chat): Promise<PickupInput | null> {
  const products = await menuProducts(chat);
  const { cart } = await loadChat(chat.db, chat.chatId);
  const lines = keepProducts(cart, new Set(products.keys())).carts[0]?.lines ?? [];
  if (lines.length === 0) return null;
  return { input: await loadAvailabilityInput(chat.db, now()), lines };
}

/** The days that the whole cart can be picked up on, one in a row; a sentence without buttons when there are none. */
export function daysView(chat: Chat, { input, lines }: PickupInput): View {
  const days = bookableDates(input).filter((date) => fittingTimes(input, lines, date).length > 0);
  if (days.length === 0) return { text: chat.texts.noPickup };
  return {
    text: chat.texts.pickDay,
    keyboard: { inline_keyboard: days.map((date) => [{ text: buttonText(chat.texts.dayLabel(date)), callback_data: pressData.day(date) }]) },
  };
}

/** The times of one day, four in a row, and a last row that goes back to the days. */
function timesView(chat: Chat, date: string, times: string[]): View {
  const buttons = times.map((time) => ({ text: chat.texts.timeLabel(time), callback_data: pressData.time(date, time) }));
  const rows = Array.from({ length: Math.ceil(buttons.length / TIMES_PER_ROW) }, (_, i) => buttons.slice(i * TIMES_PER_ROW, (i + 1) * TIMES_PER_ROW));
  return {
    text: chat.texts.pickTime(date),
    keyboard: { inline_keyboard: [...rows, [{ text: buttonText(chat.texts.otherDay), callback_data: pressData.days }]] },
  };
}

/** The cart message's button: the days, in a new message. An empty cart is the toast only. */
export async function pickupPress(chat: Chat, answer: Answer): Promise<void> {
  const data = await loadPickupInput(chat);
  if (!data) {
    await answer(chat.texts.cartEmpty);
    return;
  }
  await answer();
  const { text, keyboard } = daysView(chat, data);
  await send(chat, text, keyboard);
}

/**
 * "days" and "day": the pressed message shows the days, or the times of one day. A day with no time left (its Cutoff
 * passed, the shop closed, a date that does not exist) shows the days.
 */
export async function daysPress(chat: Chat, messageId: number | null, press: Extract<Press, { kind: "days" | "day" }>, answer: Answer): Promise<void> {
  const data = await loadPickupInput(chat);
  if (!data) {
    await answer(chat.texts.cartEmpty);
    return;
  }
  await answer();
  const times = press.kind === "day" ? fittingTimes(data.input, data.lines, press.date) : [];
  const { text, keyboard } = press.kind === "day" && times.length > 0 ? timesView(chat, press.date, times) : daysView(chat, data);
  await showMessage(chat, messageId, text, keyboard);
}

/**
 * A time is chosen. Under the lock of the chat's row the cart as it is now is checked against the availability that
 * was loaded before (inside the transaction only `tx` and the one edit of the cart message are used); when it fits the
 * pickup goes into the cart. Then the pressed message shows the choice with a button to change it, and the phone is
 * asked for with a reply keyboard that has a contact button, in a new message (a message with a reply keyboard cannot
 * be edited, so it is never edited afterwards).
 */
export async function timePress(chat: Chat, messageId: number | null, press: Extract<Press, { kind: "time" }>, answer: Answer): Promise<void> {
  const products = await menuProducts(chat);
  const input = await loadAvailabilityInput(chat.db, now());
  const pickup = { date: press.date, time: press.time };
  type Outcome = { kind: "empty" } | { kind: "unfit"; lines: CartLine[] } | { kind: "chosen" };
  let outcome = { kind: "empty" } as Outcome;

  const { replaced } = await changeCart(
    chat.db,
    chat.chatId,
    new Set(products.keys()),
    (cart) => {
      const lines = cart.carts[0]?.lines ?? [];
      if (lines.length === 0) outcome = { kind: "empty" };
      else if (!fittingTimes(input, lines, press.date).includes(press.time)) outcome = { kind: "unfit", lines };
      else outcome = { kind: "chosen" };
      return { cart: outcome.kind === "chosen" ? choosePickup(cart, 0, pickup) : cart, toast: "" };
    },
    editCartMessage(chat, products),
  );
  await answer(outcome.kind === "empty" ? chat.texts.cartEmpty : outcome.kind === "unfit" ? chat.texts.timeGone : undefined);
  if (replaced !== null) await deleteQuietly(chat, replaced);

  if (outcome.kind === "unfit") {
    const { text, keyboard } = daysView(chat, { input, lines: outcome.lines });
    await showMessage(chat, messageId, text, keyboard);
  }
  if (outcome.kind === "chosen") {
    await showMessage(chat, messageId, chat.texts.pickup(pickup), {
      inline_keyboard: [[{ text: buttonText(chat.texts.changeTime), callback_data: pressData.days }]],
    });
    await send(chat, chat.texts.askPhone, chat.texts.shareKeyboard);
  }
}
