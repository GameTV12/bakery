/**
 * The only source of "now" in app code (an ESLint rule bans the system time
 * everywhere else). It works in Europe/Prague terms, and tests can set it.
 */

import { type Env, isFakesMode } from "./container";

export const TIME_ZONE = "Europe/Prague";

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
