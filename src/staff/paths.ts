/** Where the Staff sign-in page is. The proxy lets it through without a session. */
export const SIGN_IN_PATH = "/staff/prihlaseni";

/** The desk, where sign-in leads by default. */
const DESK_PATH = "/staff";

const COUNTER_PATH = "/staff/vydej";
const PHONE_PATH = "/staff/telefon";
const PACKING_PATH = "/staff/baleni";
const PLAN_PATH = "/staff/peceni";
const OVERVIEW_PATH = "/staff/prehled";
const EVENING_PATH = "/staff/vecer";
const SETTINGS_PATH = "/staff/nastaveni";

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

/** The pickup counter: search by code, name or phone. With a query it shows what matches (one match opens it). */
export function counterPath(query?: string): string {
  return query ? `${COUNTER_PATH}?${new URLSearchParams({ q: query })}` : COUNTER_PATH;
}

/** The pickup view of one Reservation: its items, total and the "Vydáno" button. */
export function pickupViewPath(id: number): string {
  return `${COUNTER_PATH}/${id}`;
}

/** Phone entry: Staff type in a Reservation during a call. `createdId` is the Reservation that was just created, shown on top. */
export function phoneEntryPath(createdId?: number): string {
  return createdId === undefined ? PHONE_PATH : `${PHONE_PATH}?hotovo=${createdId}`;
}

/** The packing list, for one day (`YYYY-MM-DD`) or, without a day, for today. */
export function packingPath(day?: string): string {
  return day ? `${PACKING_PATH}?den=${day}` : PACKING_PATH;
}

/** The Bake Plan, for one day (`YYYY-MM-DD`) or, without a day, for today. */
export function planPath(day?: string): string {
  return day ? `${PLAN_PATH}?den=${day}` : PLAN_PATH;
}

/** The print view of the Bake Plan, for one day or, without a day, for today. */
export function planPrintPath(day?: string): string {
  return day ? `${PLAN_PATH}/tisk?den=${day}` : `${PLAN_PATH}/tisk`;
}

/** The evening form (the Run Results of a day), for one day (`YYYY-MM-DD`) or, without a day, for today. */
export function eveningPath(day?: string): string {
  return day ? `${EVENING_PATH}?den=${day}` : EVENING_PATH;
}

/** The owner's 14-day overview; `onlyNew` keeps the Reservations that came in since yesterday. */
export function overviewPath(onlyNew = false): string {
  return onlyNew ? `${OVERVIEW_PATH}?nove=1` : OVERVIEW_PATH;
}

/** The Shopping List: what to buy for the Bake Runs of the next `days` days (without it, the default number of days). */
export function shoppingListPath(days?: number): string {
  return days === undefined ? `${OVERVIEW_PATH}/nakup` : `${OVERVIEW_PATH}/nakup?dni=${days}`;
}

/** What Customers asked the assistant for and the bakery does not make, grouped. */
export function unmetRequestsPath(): string {
  return `${OVERVIEW_PATH}/poptavka`;
}

/** The AI usage: calls, tokens, latency and estimated cost per day and model. */
export function aiUsagePath(): string {
  return `${OVERVIEW_PATH}/ai`;
}

/** The owner's settings: the list of Products. */
export function settingsPath(): string {
  return SETTINGS_PATH;
}

/** The form for a new Product. */
export function newProductPath(): string {
  return `${SETTINGS_PATH}/vyrobky/novy`;
}

/** The editor of one Product. */
export function productPath(id: number): string {
  return `${SETTINGS_PATH}/vyrobky/${id}`;
}

/** The Standard Schedule: every Product's runs, or the editor of one Product's runs. */
export function schedulePath(productId?: number): string {
  return productId === undefined ? `${SETTINGS_PATH}/rozvrh` : `${SETTINGS_PATH}/rozvrh/${productId}`;
}

/** The Counter Stock of one day (`YYYY-MM-DD`) or, without a day, of today. */
export function dayStockPath(day?: string): string {
  return day ? `${SETTINGS_PATH}/den?den=${day}` : `${SETTINGS_PATH}/den`;
}

/** The suggested Counter Stock of one day (`YYYY-MM-DD`) or, without a day, of tomorrow. */
export function suggestionsPath(day?: string): string {
  return day ? `${SETTINGS_PATH}/navrhy?den=${day}` : `${SETTINGS_PATH}/navrhy`;
}

/** The limits of Reservations and the after-Cutoff share. */
export function limitsPath(): string {
  return `${SETTINGS_PATH}/limity`;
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

/** An id (of a Reservation or a Product) in a URL: a plain number of up to 9 digits, otherwise null. */
export function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}
