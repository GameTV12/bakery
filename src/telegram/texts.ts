/**
 * Everything the bot says itself, in the Customer's Telegram language (the messages of `Telegram`, `Pickup` and
 * `ProductPhoto` exist in all five languages). The assistant's reply is the model's own text, so it is not here. Nor
 * are the notices (`assistantTexts`): they are Czech sentences until ticket 21, and so far only the Product names in
 * them follow the language of the message.
 */

import { createTranslator } from "next-intl";
import { sharedMessages } from "@/i18n/messages";
import type { Locale } from "@/i18n/locale";
import { pickupFormatter } from "@/i18n/pickup";
import type { Pickup } from "@/lib/availability";
import { BOOKABLE_DAYS } from "@/lib/availability";
import { BAKERY_PHONE } from "@/lib/bakery";
import type { ContactKeyboard } from "@/lib/telegram";

export function botTexts(locale: Locale, today: string) {
  const messages = sharedMessages(locale);
  const t = createTranslator({ locale, messages, namespace: "Telegram" });
  const tPickup = createTranslator({ locale, messages, namespace: "Pickup" });
  const tPhoto = createTranslator({ locale, messages, namespace: "ProductPhoto" });
  const { when, day, time } = pickupFormatter(tPickup, locale, today);

  return {
    /** The greeting of /start: what the bot does, a request not to write personal data, and the demo notice. */
    greeting: [t("start"), t("privacy"), t("demo")].join("\n\n"),
    menu: t("menu"),
    category: (category: string) => t("category", { category }),
    back: t("back"),
    emptyMenu: t("emptyMenu"),
    product: (name: string, price: string) => t("product", { name, price }),
    answers: (phrase: string) => t("answers", { phrase }),
    earliest: (pickup: Pickup) => t("earliest", { when: when(pickup) }),
    unavailable: t("unavailable", { days: BOOKABLE_DAYS }),
    add: (count: number) => t("add", { count }),
    set: (count: number) => t("set", { count }),
    remove: t("remove"),
    less: (name: string) => t("less", { name }),
    more: (name: string) => t("more", { name }),
    inCart: (count: number, name: string) => t("inCart", { count, name }),
    removed: (name: string) => t("removed", { name }),
    notInCart: t("notInCart"),
    gone: t("gone"),
    cart: (total: string) => t("cart", { total }),
    cartLine: (count: number, name: string, price: string) => t("cartLine", { count, name, price }),
    cartEmpty: t("cartEmpty"),
    overloaded: t("overloaded"),
    rateLimited: t("rateLimited"),
    tooLong: (max: number) => t("tooLong", { max }),
    textOnly: t("textOnly"),
    /** "Rozumím: koláč s mákem": what the bot made of a voice message, before the cards. */
    heard: (text: string) => t("heard", { text }),
    voiceTooLong: (seconds: number) => t("voiceTooLong", { seconds }),
    voiceUnclear: t("voiceUnclear"),
    voiceFailed: t("voiceFailed"),
    chosen: (option: string) => t("chosen", { option }),
    expired: t("expired"),
    failed: t("failed"),
    /** "ilustrační foto": the label that is part of the page on the website, so a photo's caption carries it. */
    photoLabel: tPhoto("label"),
    commandStart: t("commandStart"),
    commandMenu: t("commandMenu"),
    commandCart: t("commandCart"),
    pickupButton: t("pickupButton"),
    /** "Vyzvednutí: dnes v 10:00". */
    pickup: (pickup: Pickup) => t("pickup", { when: when(pickup) }),
    pickDay: t("pickDay"),
    pickTime: (date: string) => t("pickTime", { day: day(date) }),
    /** The label of a day button ("dnes", "zítra", "so 5. 12."). */
    dayLabel: day,
    /** The label of a time button ("9:00"). */
    timeLabel: time,
    otherDay: t("otherDay"),
    changeTime: t("changeTime"),
    noPickup: t("noPickup", { days: BOOKABLE_DAYS }),
    timeGone: t("timeGone"),
    askPhone: t("askPhone"),
    /** The reply keyboard that shares the sender's own phone number. */
    shareKeyboard: {
      keyboard: [[{ text: t("sharePhone"), request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    } satisfies ContactKeyboard,
    ownNumberOnly: t("ownNumberOnly"),
    reserved: (code: string) => t("reserved", { code }),
    reservedPending: (code: string) => t("reservedPending", { code }),
    reservation: (code: string) => t("reservation", { code }),
    total: (total: string) => t("total", { total }),
    showCode: t("showCode"),
    cancel: t("cancel"),
    cancelled: (code: string) => t("cancelled", { code }),
    cannotCancel: t("cannotCancel"),
    raced: t("raced"),
    callUs: t("callUs", { phone: BAKERY_PHONE }),
    badPhone: t("badPhone"),
    offerChanged: t("offerChanged"),
  };
}

export type BotTexts = ReturnType<typeof botTexts>;
