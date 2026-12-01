/**
 * The end of the way in the chat: the shared contact makes the Reservation, the Pickup Code comes back as a QR code
 * with a button to cancel, and that button cancels. Both go through the Reservation service, as the website does.
 */

import { formatPrice } from "@/i18n/price";
import { qrPng } from "@/lib/qr";
import { shorten } from "@/lib/shorten";
import { TelegramError } from "@/lib/telegram";
import { cancelReservation, getReservation } from "@/reservations/service";
import { renewCartMessage } from "./cart";
import type { Chat } from "./chat";
import { customerName, ownPhone } from "./contact";
import { buttonText, CAPTION_MAX } from "./limits";
import { reason } from "./log";
import { daysView, loadPickupInput } from "./pickup";
import { type Press, pressData } from "./press";
import { type Answer, deleteQuietly, removeButtons, send } from "./send";
import { type Reserved, reserveCart } from "./store";
import type { Incoming } from "./update";

/** Takes the keyboard of the contact button away from the Customer's screen. */
const REMOVE_KEYBOARD = { remove_keyboard: true } as const;

/**
 * A contact message. A contact that is not the sender's own number is not taken, and the Customer is asked again with
 * the button. Otherwise the cart is reserved (`reserveCart`) and the Customer is told how it went.
 */
export async function handleContact(chat: Chat, contact: Extract<Incoming, { kind: "contact" }>): Promise<void> {
  const phone = ownPhone(contact);
  if (phone === null) {
    await send(chat, chat.texts.ownNumberOnly, chat.texts.shareKeyboard);
    return;
  }
  const reserved = await reserveCart(chat.db, chat.chatId, {
    name: customerName(contact.firstName, contact.lastName),
    phone,
    telegramUserId: contact.senderId,
  });
  await tell(chat, reserved);
}

async function tell(chat: Chat, reserved: Reserved): Promise<void> {
  const { texts } = chat;
  switch (reserved.kind) {
    case "created":
      await tellCreated(chat, reserved);
      return;
    case "empty":
      await send(chat, texts.cartEmpty, REMOVE_KEYBOARD);
      return;
    case "no_pickup":
      await offerDays(chat);
      return;
    case "unavailable":
      await offerDays(chat, texts.raced);
      return;
    case "call_us":
      await send(chat, texts.callUs, REMOVE_KEYBOARD);
      return;
    case "invalid":
      if (reserved.fields.includes("phone")) {
        await send(chat, texts.badPhone, REMOVE_KEYBOARD);
        return;
      }
      // A line of the cart is not in the menu any more: the cart is shown again without it.
      await renewCartMessage(chat, "cart");
      await send(chat, texts.offerChanged, REMOVE_KEYBOARD);
      return;
  }
}

/** The days to choose from, in a new message; `intro` goes before them (and is left out when there is no day). */
async function offerDays(chat: Chat, intro?: string): Promise<void> {
  const data = await loadPickupInput(chat);
  if (!data) {
    await send(chat, chat.texts.cartEmpty, REMOVE_KEYBOARD);
    return;
  }
  const { text, keyboard } = daysView(chat, data);
  await send(chat, keyboard && intro !== undefined ? intro : text, keyboard);
}

/**
 * The Reservation exists, so every step after it is made to get the code to the Customer, and nothing after it fails
 * the update (the Customer would reserve twice): the thanks (it names the code and takes the contact keyboard away,
 * because the next message has an inline one) is best effort, the QR code goes as a photo and as a text when Telegram
 * refuses the photo, and when all of that fails, for any reason but a blocked bot (403), the code goes once more as a
 * plain text that needs no database. The cart message that has been used up is deleted last.
 */
async function tellCreated(chat: Chat, reserved: Extract<Reserved, { kind: "created" }>): Promise<void> {
  const { texts } = chat;
  try {
    await send(chat, (reserved.status === "pending" ? texts.reservedPending : texts.reserved)(reserved.pickupCode), REMOVE_KEYBOARD);
  } catch (error) {
    console.error(`telegram: the thanks could not be sent: ${reason(error)}`);
  }
  try {
    await sendCode(chat, reserved.accessToken);
  } catch (error) {
    console.error(`telegram: the code could not be sent: ${reason(error)}`);
    if (!(error instanceof TelegramError && error.code === 403)) await sendLastChance(chat, reserved);
  }
  if (reserved.cartMessageId !== null) await deleteQuietly(chat, reserved.cartMessageId);
}

/** The code and the button to cancel as a plain text, from what the creation gave: no database. Its failure is only logged. */
async function sendLastChance(chat: Chat, reserved: Extract<Reserved, { kind: "created" }>): Promise<void> {
  const { texts } = chat;
  const keyboard = { inline_keyboard: [[{ text: buttonText(texts.cancel), callback_data: pressData.cancel(reserved.accessToken) }]] };
  try {
    await send(chat, `${texts.reservation(reserved.pickupCode)}\n${texts.showCode}`, keyboard);
  } catch (error) {
    console.error(`telegram: the code could not be sent as a plain text either: ${reason(error)}`);
  }
}

/**
 * The Pickup Code as a QR code, with the code, the pickup, the total, the lines and the button to cancel as its caption.
 * When Telegram refuses the photo, for any reason but a blocked bot (403), the same goes as a text message.
 */
async function sendCode(chat: Chat, accessToken: string): Promise<void> {
  const { texts, locale } = chat;
  const view = await getReservation(chat.db, accessToken, locale);
  if (!view) throw new Error("The Reservation that was just created cannot be read");

  const lines = view.items.map((item) => texts.cartLine(item.quantity, item.name, formatPrice(item.unitPriceMinor * item.quantity, locale)));
  const caption = shorten(
    [texts.reservation(view.pickupCode), texts.pickup(view.pickup), texts.total(formatPrice(view.totalMinor, locale)), texts.showCode, "", ...lines].join("\n"),
    CAPTION_MAX,
  );
  const keyboard = { inline_keyboard: [[{ text: buttonText(texts.cancel), callback_data: pressData.cancel(accessToken) }]] };

  try {
    await chat.telegram.sendPhoto({ chat_id: chat.chatId, photo: await qrPng(view.pickupCode), caption, reply_markup: keyboard });
  } catch (error) {
    if (error instanceof TelegramError && error.code === 403) throw error;
    console.error(`telegram: the QR code could not be sent: ${reason(error)}`);
    await send(chat, caption, keyboard);
  }
}

/**
 * "Zrušit": the same cancellation as the website's. The buttons go off the pressed message either way (best effort), so
 * that a Reservation is cancelled from one button once; a Reservation that was cancelled, handed over or is gone is the toast.
 */
export async function cancelPress(chat: Chat, messageId: number | null, press: Extract<Press, { kind: "cancel" }>, answer: Answer): Promise<void> {
  const view = await getReservation(chat.db, press.accessToken, chat.locale);
  const cancelled = view !== null && (await cancelReservation(chat.db, chat.card, press.accessToken));
  await answer(cancelled ? undefined : chat.texts.cannotCancel);
  if (messageId !== null) await removeButtons(chat, messageId);
  if (view && cancelled) await send(chat, chat.texts.cancelled(view.pickupCode));
}
