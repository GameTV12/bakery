/** Where the Staff sign-in page is. The proxy lets it through without a session. */
export const SIGN_IN_PATH = "/staff/prihlaseni";

/** The desk, where sign-in leads by default. */
const DESK_PATH = "/staff";

/** The sign-in page, remembering where to come back to (`next`), optionally with the wrong-credentials flag. */
export function signInPath(next: string, error = false): string {
  const query = new URLSearchParams();
  if (error) query.set("error", "1");
  query.set("next", next);
  return `${SIGN_IN_PATH}?${query}`;
}

/** The desk, for one day (`YYYY-MM-DD`) or, without a day, for today. */
export function deskPath(day?: string): string {
  return day ? `${DESK_PATH}?den=${day}` : DESK_PATH;
}

/**
 * Where sign-in may send the user afterwards (the `next` parameter). Only a path inside the Staff
 * area passes: never another site, never `//host`, never a backslash trick. Anything else is the desk.
 */
export function safeStaffPath(next: unknown): string {
  if (typeof next !== "string") return DESK_PATH;
  // "/staff" itself, or "/staff" followed by a path or a query.
  if (!/^\/staff(?:[/?][^\\\s]*)?$/.test(next)) return DESK_PATH;
  try {
    const url = new URL(next, "http://localhost");
    return url.origin === "http://localhost" && url.pathname.startsWith("/staff") ? next : DESK_PATH;
  } catch {
    return DESK_PATH;
  }
}

/** The day the desk shows: `?den=YYYY-MM-DD` when it is a real calendar date, otherwise `today`. */
export function parseDay(raw: unknown, today: string): string {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return today;
  const parsed = new Date(`${raw}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw ? raw : today;
}
