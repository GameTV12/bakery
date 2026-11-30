import { DEFAULT_LOCALE } from "./locale";

const formatter = new Intl.DateTimeFormat(DEFAULT_LOCALE, { weekday: "short", timeZone: "UTC" });

/** The short Czech name of an ISO weekday (1 = Monday ... 7 = Sunday): "po", "út", ... "ne". */
export function weekdayShort(isoWeekday: number): string {
  // 2026-11-30 is a Monday.
  return formatter.format(new Date(Date.UTC(2026, 10, 29 + isoWeekday, 12)));
}

/**
 * The weekdays of a run in a few words: all seven are "denně", three or more neighbours are a range
 * ("po–so"), the others are listed ("út, čt, so").
 */
export function weekdaysLabel(weekdays: number[], words: { daily: string }): string {
  const days = [...new Set(weekdays)].sort((a, b) => a - b);
  if (days.length === 7) return words.daily;

  const groups: number[][] = [];
  for (const day of days) {
    const last = groups.at(-1);
    if (last && last.at(-1) === day - 1) last.push(day);
    else groups.push([day]);
  }
  return groups
    .flatMap((group) => (group.length >= 3 ? [`${weekdayShort(group[0])}–${weekdayShort(group.at(-1)!)}`] : group.map(weekdayShort)))
    .join(", ");
}
