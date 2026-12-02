/**
 * The only source of "now" in app code (an ESLint rule bans the system time
 * everywhere else). It works in Europe/Prague terms, and tests can set it.
 */

import { type Env, isFakesMode } from "./container";

export const TIME_ZONE = "Europe/Prague";

/** One day in milliseconds, for a cut-off instant a number of days back. */
export const DAY_MS = 24 * 60 * 60 * 1000;

let override: Date | undefined;

/** Tests: freeze the clock at an instant. */
export function setNow(instant: Date | string): void {
  override = new Date(instant);
}

/** Tests: go back to the real time (or the fixed instant from the environment). */
export function resetClock(): void {
  override = undefined;
}

/**
 * The fixed instant for a build with fakes (Playwright). Honoured only in
 * fakes mode and never in Vercel production.
 */
function fixedInstant(env: Env): Date | undefined {
  const raw = env.BAKERY_FIXED_NOW;
  if (!raw || !isFakesMode(env)) return undefined;
  const instant = new Date(raw);
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`BAKERY_FIXED_NOW is not a date: ${raw}`);
  }
  return instant;
}

/** The current instant. */
export function now(env: Env = process.env): Date {
  const instant = override ?? fixedInstant(env);
  return instant ? new Date(instant) : new Date();
}

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function pragueParts(instant: Date): Record<string, string> {
  return Object.fromEntries(formatter.formatToParts(instant).map((p) => [p.type, p.value]));
}

/** The calendar date in Prague, as YYYY-MM-DD. */
export function pragueDate(instant: Date = now()): string {
  const p = pragueParts(instant);
  return `${p.year}-${p.month}-${p.day}`;
}

/** The wall-clock time in Prague, as HH:mm (24 hours). */
export function pragueTime(instant: Date = now()): string {
  const p = pragueParts(instant);
  return `${p.hour}:${p.minute}`;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Prague calendar dates (YYYY-MM-DD) are plain calendar maths: parse as UTC noon, add whole days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

/** Is this text a real calendar date, YYYY-MM-DD? (2026-02-30 is not.) */
export function isCalendarDate(text: string): boolean {
  // Month 13 is not a Date at all (addDays would throw), February 30 is a Date in March.
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T12:00:00Z`)) && addDays(text, 0) === text;
}

/** ISO weekday of a Prague date: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
}

/**
 * The instant of a Prague wall-clock time. Prague is only ever UTC+1 or UTC+2, so try both
 * (summer time first, which is the earlier instant when a time happens twice on the day the
 * clocks go back). A time that does not exist (02:30 on the day the clocks go forward) falls
 * back to the winter-time reading.
 */
export function pragueInstant(date: string, time: string): Date {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  for (const offsetHours of [2, 1]) {
    const candidate = new Date(asUtc - offsetHours * HOUR);
    if (pragueDate(candidate) === date && pragueTime(candidate) === time) return candidate;
  }
  return new Date(asUtc - HOUR);
}

/** "6:00" is as good as "06:00" (a browser without a time input sends what was typed). Anything else stays as it is. */
export const clockTimeOf = (text: string): string => (/^\d:\d{2}$/.test(text) ? `0${text}` : text);

/** Is this text a wall-clock time, "HH:mm" with two digits each (00:00 to 23:59)? */
export const isClockTime = (text: string): boolean => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(text);

/** The minutes since midnight of an "HH:mm" time. */
export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** When a run starts selling: the later of opening and its oven time ("HH:mm" times compare as text). */
export const sellingStart = (ovenTime: string, opensAt: string): string => (ovenTime > opensAt ? ovenTime : opensAt);
