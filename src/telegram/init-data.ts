/**
 * The init data of a Telegram Mini App: what Telegram hands to the page it opens, signed with the bot's token. Whoever
 * holds a valid one is the Telegram account in it. https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { now } from "@/lib/clock";

/** The longest init data that is read. Real init data is about 1 KB; a longer one is parsed by nobody. */
const MAX_LENGTH = 4096;

/** How old the `auth_date` of init data may be. */
const MAX_AGE_MS = 24 * 3_600_000;

export type TelegramAccount = { id: number; firstName?: string; lastName?: string };

/**
 * The Telegram account in init data (the query string `Telegram.WebApp.initData`), or null when it is not valid: no
 * token, no or a wrong `hash`, an `auth_date` that is not a plain number or is older than 24 hours at `at`, or a
 * `user` without a positive integer id, or init data of more than 4,096 characters (refused before it is parsed). Never throws.
 */
export function readInitData(raw: string, botToken: string | undefined, at: Date): TelegramAccount | null {
  if (typeof raw !== "string" || raw.length > MAX_LENGTH || !botToken) return null;

  const fields = new Map<string, string>();
  let hash: string | undefined;
  for (const [key, value] of new URLSearchParams(raw)) {
    // Telegram never repeats a field: a repeated one is somebody's try.
    if (fields.has(key) || (key === "hash" && hash !== undefined)) return null;
    if (key === "hash") hash = value;
    else fields.set(key, value);
  }
  if (hash === undefined || !/^[0-9a-f]{64}$/.test(hash)) return null;

  // Every field but the hash, also `signature`, sorted by name.
  const check = [...fields]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(check).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) return null;

  const authDate = fields.get("auth_date");
  if (authDate === undefined || !/^\d{1,15}$/.test(authDate)) return null;
  if (at.getTime() - Number(authDate) * 1000 > MAX_AGE_MS) return null;

  return accountOf(fields.get("user"));
}

/** The Telegram account in init data, checked with the bot token of the environment, as of now. */
export function currentAccount(initData: string): TelegramAccount | null {
  return readInitData(initData, process.env.TELEGRAM_BOT_TOKEN, now());
}

function accountOf(json: string | undefined): TelegramAccount | null {
  let user: unknown;
  try {
    user = JSON.parse(json ?? "");
  } catch {
    return null;
  }
  if (typeof user !== "object" || user === null) return null;
  const { id, first_name: firstName, last_name: lastName } = user as Record<string, unknown>;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return null;
  return {
    id,
    ...(typeof firstName === "string" ? { firstName } : {}),
    ...(typeof lastName === "string" ? { lastName } : {}),
  };
}
