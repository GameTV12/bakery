/**
 * The sentences the engine itself writes, in the UI language, so every channel says the same and no
 * request scope is needed. `locale` is the language of the page, or the one the Customer wrote in.
 */

import { createTranslator } from "next-intl";
import { localize } from "@/i18n/localized";
import { messagesFor } from "@/i18n/messages";
import { pickupFormatter } from "@/i18n/pickup";
import type { Locale } from "@/i18n/locale";
import { BOOKABLE_DAYS } from "@/lib/availability";
import type { Notice } from "./engine";
import { PRODUCTS_PER_MESSAGE_MAX } from "./fields";

/** The texts for one language, with the days written relative to the Prague date `today`. */
export function assistantTexts(locale: Locale, today: string) {
  const messages = messagesFor(locale);
  const t = createTranslator({ locale, messages, namespace: "Assistant" });
  const { when } = pickupFormatter(createTranslator({ locale, messages, namespace: "Pickup" }), locale, today);

  return {
    /** What the Customer sees when the model could not answer. */
    overloaded: t("overloaded"),
    /** The question that is asked when the model gave none. */
    question: t("question"),
    /** One sentence for a notice. */
    notice(notice: Notice): string {
      switch (notice.kind) {
        case "not_found":
          return t("notFound", { phrase: notice.phrase });
        case "no_more":
          return t("noMore", { phrase: notice.phrase });
        case "too_many":
          return t("tooMany", { max: PRODUCTS_PER_MESSAGE_MAX, phrases: notice.phrases.join(", ") });
        case "unavailable": {
          const name = localize(notice.product.name, locale);
          const { quantity, left, next } = notice;
          if (left > 0 && next) return t("unavailableLeftNext", { name, left, quantity, when: when(next) });
          if (left > 0) return t("unavailableLeft", { name, left });
          if (next) return t("unavailableNext", { name, quantity, when: when(next) });
          return t("unavailableNever", { name, quantity, days: BOOKABLE_DAYS });
        }
      }
    },
  };
}
