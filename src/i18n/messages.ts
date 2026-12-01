import cs from "../../messages/cs.json";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uk from "../../messages/uk.json";
import vi from "../../messages/vi.json";
import type { Locale } from "./locale";

/**
 * The messages of the app: every namespace in every language, typed after the Czech file so that a key that is missing
 * in another language is a compile error (and `src/i18n/messages.test.ts` checks the rest). Server code only: it holds
 * all five files, so the client gets the namespaces it needs through `NextIntlClientProvider`, never this module.
 * Staff screens ask for `DEFAULT_LOCALE`, because Staff stays Czech.
 */
export type Messages = typeof cs;

const MESSAGES: Record<Locale, Messages> = { cs, en, vi, uk, ru };

export function messagesFor(locale: Locale): Messages {
  return MESSAGES[locale];
}
