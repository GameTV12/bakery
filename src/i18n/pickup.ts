import type { Pickup } from "@/lib/availability";
import { addDays } from "@/lib/clock";
import type { Locale } from "./locale";

/** One formatter per locale: built once, not on every call. */
const dayFormatters = new Map<Locale, Intl.DateTimeFormat>();

function dayFormatter(locale: Locale): Intl.DateTimeFormat {
  let formatter = dayFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      weekday: "short",
      day: "numeric",
      month: "numeric",
      timeZone: "UTC", // the date is a calendar date, not an instant: noon UTC is the same day everywhere
    });
    dayFormatters.set(locale, formatter);
  }
  return formatter;
}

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
  return dayFormatter(locale).format(new Date(`${date}T12:00:00Z`));
}

/** "09:00" -> "9:00". */
export function pickupTimeLabel(time: string): string {
  return time.replace(/^0/, "");
}

/** The translate function of the `Pickup` messages, as far as the formatter needs it. */
type PickupTranslate = (key: "today" | "tomorrow" | "at", values?: { day: string; time: string }) => string;

/**
 * Formats pickups as "dnes v 10:00" or "so 5. 12. v 9:00", relative to the Prague date `today`. Pure: the caller
 * brings the translate function (a Server Component gets it from getTranslations, the assistant's engine
 * from createTranslator).
 */
export function pickupFormatter(t: PickupTranslate, locale: Locale, today: string) {
  const words = { today: t("today"), tomorrow: t("tomorrow") };
  return {
    day: (date: string) => pickupDayLabel(date, today, locale, words),
    time: pickupTimeLabel,
    when: (pickup: Pickup) => t("at", { day: pickupDayLabel(pickup.date, today, locale, words), time: pickupTimeLabel(pickup.time) }),
  };
}
