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

export function botTexts(locale: Locale, today: string) {
  const messages = sharedMessages(locale);
  const t = createTranslator({ locale, messages, namespace: "Telegram" });
  const tPickup = createTranslator({ locale, messages, namespace: "Pickup" });
  const tPhoto = createTranslator({ locale, messages, namespace: "ProductPhoto" });
  const { when } = pickupFormatter(tPickup, locale, today);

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
    chosen: (option: string) => t("chosen", { option }),
    expired: t("expired"),
    failed: t("failed"),
    /** "ilustrační foto": the label that is part of the page on the website, so a photo's caption carries it. */
    photoLabel: tPhoto("label"),
    commandStart: t("commandStart"),
    commandMenu: t("commandMenu"),
    commandCart: t("commandCart"),
  };
}

export type BotTexts = ReturnType<typeof botTexts>;
