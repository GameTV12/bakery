import { addDays, isCalendarDate } from "@/lib/clock";
import { FINAL_DAYS_BACK } from "@/schedule/fields";

/** How many days before today Staff may still record a Run Result: the days the Standard Schedule keeps final. */
export const EVENING_DAYS_BACK = FINAL_DAYS_BACK;
/** How many days ahead, from tomorrow, suggestions are made. */
export const SUGGESTION_DAYS_AHEAD = 7;
/** A suggestion looks at this many same weekdays before the day (7, 14, 21 and 28 days back). */
export const SUGGESTION_WEEKS = 4;

/** Today and the `EVENING_DAYS_BACK` days before it: the days Staff record Run Results for. */
export const isEveningDay = (date: string, today: string): boolean =>
  isCalendarDate(date) && date <= today && date >= addDays(today, -EVENING_DAYS_BACK);

/** Tomorrow to `SUGGESTION_DAYS_AHEAD` days from today: the days suggestions are made for. */
export const isSuggestionDay = (date: string, today: string): boolean =>
  isCalendarDate(date) && date > today && date <= addDays(today, SUGGESTION_DAYS_AHEAD);
