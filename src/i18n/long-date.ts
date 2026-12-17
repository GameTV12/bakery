import { DEFAULT_LOCALE, type Locale } from "./locale";

/** One formatter per locale for each of the two labels: built once, not on every call. */
const longFormatters = new Map<Locale, Intl.DateTimeFormat>();
const dayMonthFormatters = new Map<Locale, Intl.DateTimeFormat>();

function cached(cache: Map<Locale, Intl.DateTimeFormat>, locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let formatter = cache.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    cache.set(locale, formatter);
  }
  return formatter;
}

/** A Prague calendar date (YYYY-MM-DD) in words, with the weekday: "úterý 1. prosince 2026". */
export function longDateLabel(date: string, locale: Locale = DEFAULT_LOCALE): string {
  return cached(longFormatters, locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC", // a calendar date, not an instant: noon UTC is the same day everywhere
  }).format(new Date(`${date}T12:00:00Z`));
}

/** A Prague calendar date (YYYY-MM-DD) as the day and the month: "8. 12.". */
export function dayMonthLabel(date: string, locale: Locale = DEFAULT_LOCALE): string {
  return cached(dayMonthFormatters, locale, { day: "numeric", month: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}
