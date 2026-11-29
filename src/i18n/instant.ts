import { pragueDate, pragueTime, TIME_ZONE } from "@/lib/clock";
import { DEFAULT_LOCALE } from "./locale";
import { pickupTimeLabel } from "./pickup";

const dayMonth = new Intl.DateTimeFormat(DEFAULT_LOCALE, { day: "numeric", month: "numeric", timeZone: TIME_ZONE });

/**
 * An instant in Prague time for the Staff screens: "14:05" on `referenceDate` (a Prague date), otherwise
 * with the day and month, "30. 11. 14:05". With no reference date the day is always shown.
 */
export function instantLabel(instant: Date, referenceDate: string | null): string {
  const time = pickupTimeLabel(pragueTime(instant));
  return pragueDate(instant) === referenceDate ? time : `${dayMonth.format(instant)} ${time}`;
}
