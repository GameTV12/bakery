import { DEFAULT_LOCALE, type Locale } from "./locale";

/** A Prague calendar date (YYYY-MM-DD) in words, with the weekday: "úterý 1. prosince 2026". */
export function longDateLabel(date: string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC", // a calendar date, not an instant: noon UTC is the same day everywhere
  }).format(new Date(`${date}T12:00:00Z`));
}

/** A Prague calendar date (YYYY-MM-DD) as the day and the month: "8. 12.". */
export function dayMonthLabel(date: string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}
