import { addDays } from "@/lib/clock";
import type { Locale } from "./locale";

/**
 * A pickup day for display: "today" and "tomorrow" in words (relative to the Prague date `today`),
 * otherwise the short weekday with the day and month in the locale's style (cs: "so 5. 12.").
 */
export function pickupDayLabel(
  date: string,
  today: string,
  locale: Locale,
  words: { today: string; tomorrow: string },
): string {
  if (date === today) return words.today;
  if (date === addDays(today, 1)) return words.tomorrow;
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "numeric",
    timeZone: "UTC", // the date is a calendar date, not an instant: noon UTC is the same day everywhere
  }).format(new Date(`${date}T12:00:00Z`));
}

/** "09:00" -> "9:00". */
export function pickupTimeLabel(time: string): string {
  return time.replace(/^0/, "");
}
