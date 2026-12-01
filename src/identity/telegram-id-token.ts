/**
 * The ID token of "Log In With Telegram" (OpenID Connect, https://oauth.telegram.org). Telegram has no UserInfo
 * endpoint: everything we learn about the Customer is in this token, so it is checked as strictly as a token can be.
 */

import { type JWTVerifyGetKey, jwtVerify } from "jose";
import { normalizePhone } from "@/lib/phone";
import { customerName, internationalPhone } from "@/telegram/contact";
import { telegramAccountId } from "./telegram-account";

export const TELEGRAM_ISSUER = "https://oauth.telegram.org";

/** What a good token says about the Customer. */
export type TelegramProfile = {
  /** The Telegram account: the number that the bot and the Mini App store as `telegramUserId`. */
  id: number;
  name: string;
  /** E.164, only when Telegram vouches for it (the scope "phone" and the Customer's consent). */
  phone: string | null;
};

function verifiedPhone(claims: Record<string, unknown>): string | null {
  const raw = claims.phone_number;
  if (typeof raw !== "string" || claims.phone_number_verified === false) return null;
  return normalizePhone(internationalPhone(raw));
}

/**
 * The Customer of an ID token, or null when the token is not good: not signed by one of `keys` with RS256 or ES256, not
 * issued by Telegram, not for this client (`clientId`), expired at `at` (no tolerance, `exp` required), or without a
 * usable `id`. Never throws for a bad token, also when the keys cannot be fetched.
 */
export async function verifyTelegramIdToken(
  token: string,
  { keys, clientId, at }: { keys: JWTVerifyGetKey; clientId: string; at: Date },
): Promise<TelegramProfile | null> {
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: TELEGRAM_ISSUER,
      audience: clientId,
      algorithms: ["RS256", "ES256"],
      currentDate: at,
      requiredClaims: ["exp"],
      clockTolerance: 0,
    });
    // The `id` claim is the account, `sub` is not.
    const id = telegramAccountId(payload.id);
    if (id === null) return null;
    const name = typeof payload.name === "string" ? payload.name : undefined;
    return { id, name: customerName(name, undefined), phone: verifiedPhone(payload) };
  } catch {
    return null;
  }
}
