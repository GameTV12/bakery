import { createHmac } from "node:crypto";

/** The bot token of the tests and of the Playwright server. It belongs to no real bot. */
export const TEST_BOT_TOKEN = "123456789:TEST-bot-token-for-Bakery8-unit-tests";

/**
 * Signs fields the way Telegram signs the init data of a Mini App, and gives the query string. `auth_date` is in seconds.
 * (A test helper: the app only ever checks the signature.)
 */
export function signInitData(fields: Record<string, string>, token: string = TEST_BOT_TOKEN): string {
  const check = Object.entries(fields)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

/** The init data of a Telegram account (`user` is JSON), signed for `at` (a Date). */
export function initDataOf(
  user: { id: number; first_name?: string; last_name?: string },
  at: Date,
  token: string = TEST_BOT_TOKEN,
): string {
  return signInitData({ auth_date: String(Math.floor(at.getTime() / 1000)), user: JSON.stringify(user) }, token);
}
