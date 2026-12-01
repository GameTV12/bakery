import cs from "../../messages/cs.json";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uk from "../../messages/uk.json";
import vi from "../../messages/vi.json";
import type { Locale } from "./locale";

/**
 * The message namespaces that exist in all five languages: what the Telegram bot says, the pickup words it shares
 * with the site and the sign-in buttons. Until ticket 21 the rest of the app shows the Czech messages (src/i18n/request.ts). Typed so that
 * a key that is missing in a language is a compile error.
 */
type SharedMessages = Pick<typeof cs, "Pickup" | "ProductPhoto" | "SignIn" | "Telegram">;

const SHARED_MESSAGES: Record<Locale, SharedMessages> = { cs, en, vi, uk, ru };

export function sharedMessages(locale: Locale): SharedMessages {
  return SHARED_MESSAGES[locale];
}
