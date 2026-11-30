import type { Locale } from "./locale";

/** Text stored in the database: Czech is the source, the other languages are optional. */
export type LocalizedText = { cs: string } & Partial<Record<Exclude<Locale, "cs">, string>>;

/** The text in the given language, or the Czech source when it has no translation. */
export function localize(text: LocalizedText, locale: Locale): string {
  return text[locale] || text.cs;
}

/** A list of texts per language, such as the search descriptors of a Product. A language may have none. */
export type LocalizedList = Partial<Record<Locale, string[]>>;
