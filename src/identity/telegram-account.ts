/** What a Telegram account is, with no dependency on Better Auth: the one rule that every reader of an account id shares. */

/** The `providerId` of the `account` row that a sign-in with Telegram leaves (not the Reservation channel "telegram"). */
export const TELEGRAM_PROVIDER_ID = "telegram";

/** A Telegram account id as a positive safe integer, from a number or from digits, or null. */
export function telegramAccountId(value: unknown): number | null {
  const id = typeof value === "string" && /^\d{1,16}$/.test(value) ? Number(value) : value;
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
}
