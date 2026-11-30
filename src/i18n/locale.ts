export const LOCALES = ["cs", "en", "vi", "uk", "ru"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "cs";

/** The languages a Product's texts are translated into: every language but the Czech source. */
export const TRANSLATED_LOCALES = ["en", "vi", "uk", "ru"] as const;
export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number];
export const LOCALE_COOKIE = "bakery8-locale";

/**
 * The request header the proxy (`src/proxy.ts`) sets to "1" on every Staff request. Staff screens are
 * Czech whatever language the browser asks for. A client could send it itself to a public page, but
 * that only switches its own UI to Czech, so it is not a security boundary.
 */
export const STAFF_AREA_HEADER = "x-bakery8-staff";

/** How each language is written in its own language, for the switcher. */
export const ENDONYMS: Record<Locale, string> = {
  cs: "Čeština",
  en: "English",
  vi: "Tiếng Việt",
  uk: "Українська",
  ru: "Русский",
};

// Slovak has no UI of its own. Its readers use the Czech one.
const ALIASES: Record<string, Locale> = { sk: "cs" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** The UI language of a language tag ("cs-CZ", "sk"): Slovak readers use the Czech one. Undefined for any other. */
export function toLocale(languageTag: string): Locale | undefined {
  const primary = languageTag.split("-")[0].toLowerCase();
  if (isLocale(primary)) return primary;
  // An own property only: "constructor" and "__proto__" are not languages.
  return Object.hasOwn(ALIASES, primary) ? ALIASES[primary] : undefined;
}

/** The single best supported locale in an Accept-Language header (browser order breaks ties), if any. */
function fromAcceptLanguage(header: string): Locale | undefined {
  const candidates: { locale: Locale; q: number; index: number }[] = [];
  header.split(",").forEach((part, index) => {
    const [tag, ...params] = part.trim().split(";");
    const locale = toLocale(tag.trim());
    if (!locale) return;
    const qParam = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    const q = qParam ? Number(qParam.slice(2)) : 1;
    if (!Number.isFinite(q) || q <= 0) return;
    candidates.push({ locale, q, index });
  });
  candidates.sort((a, b) => b.q - a.q || a.index - b.index);
  return candidates[0]?.locale;
}

/**
 * The language of a request: Czech for a Staff request (`staffArea`), otherwise the switcher's
 * cookie if valid, otherwise the best supported language in Accept-Language, otherwise Czech.
 */
export function resolveLocale(input: {
  cookie?: string | null;
  acceptLanguage?: string | null;
  staffArea?: boolean;
}): Locale {
  if (input.staffArea) return DEFAULT_LOCALE;
  if (isLocale(input.cookie)) return input.cookie;
  if (input.acceptLanguage) {
    const fromHeader = fromAcceptLanguage(input.acceptLanguage);
    if (fromHeader) return fromHeader;
  }
  return DEFAULT_LOCALE;
}
