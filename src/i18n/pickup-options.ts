import {
  type AvailabilityInput,
  BOOKABLE_DAYS,
  bookableDates,
  isBookable,
  type LinePlan,
  type Pickup,
  pickupTimes,
} from "@/lib/availability";
import { pragueDate } from "@/lib/clock";

/** One option of a select: the value to send and the text to show. */
export type PickupOption = { value: string; label: string };

/** What the pickup selects need to know, all from the server (it owns the clock and the opening hours). */
export type PickupOptions = {
  /** The days that can still be booked, in order. */
  days: PickupOption[];
  /** The times of a whole day. */
  times: PickupOption[];
  /** Today's date, and its times that are still ahead. */
  today: string;
  todayTimes: PickupOption[];
};

/**
 * The options of the pickup selects of the cart and of Staff phone entry: the next 14 days, the times of a whole day,
 * and `todayTimes`, today's times that are still ahead. Today is left out of the days when no time of it is ahead
 * (after the last slot), so a day with an empty list of times can never be chosen. `format` is the pickup formatter
 * (`pickupFormatter`).
 */
export function pickupOptions(input: AvailabilityInput, format: { day: (date: string) => string; time: (time: string) => string }): PickupOptions {
  const today = pragueDate(input.now);
  const times: PickupOption[] = pickupTimes(input).map((time) => ({ value: time, label: format.time(time) }));
  const todayTimes = times.filter((option) => isBookable(input, { date: today, time: option.value }));
  const days: PickupOption[] = bookableDates(input)
    .filter((date) => date !== today || todayTimes.length > 0)
    .map((date) => ({ value: date, label: format.day(date) }));
  return { days, times, today, todayTimes };
}

/** The translate function of the `Cart` messages, as far as `lineWarning` needs it. */
type CartTranslate = (key: "only" | "onlyNext" | "cannot" | "cannotSoon", values: { count?: number; when?: string; days?: number }) => string;

/** Why a line does not fit at the pickup, and when it would: null when it fits. Used by the cart and by phone entry. */
export function lineWarning(line: LinePlan, t: CartTranslate, when: (pickup: Pickup) => string): string | null {
  if (line.ok) return null;
  const available = line.run?.available ?? 0;
  if (available > 0) {
    return line.next ? t("onlyNext", { count: available, when: when(line.next) }) : t("only", { count: available });
  }
  return line.next ? t("cannot", { when: when(line.next) }) : t("cannotSoon", { days: BOOKABLE_DAYS });
}
