/**
 * "Log In With Telegram" as a Better Auth generic OAuth provider. The real identity and the fake one share this
 * config: they differ only in where the Customer is sent, how the code becomes tokens and which keys sign the ID token,
 * so the verification of the token and what is remembered of the Customer run the same code in a test as in production.
 */

import type { GenericOAuthConfig } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import type { JWTVerifyGetKey } from "jose";
import type { Database } from "@/db/client";
import { telegramPhones } from "@/db/schema";
import { now } from "@/lib/clock";
import { TELEGRAM_PROVIDER_ID } from "./telegram-account";
import { verifyTelegramIdToken } from "./telegram-id-token";

/** The e-mail address that Better Auth insists on and Telegram does not have. `.invalid` can never be a real mailbox. */
export const telegramPlaceholderEmail = (telegramUserId: number): string => `${telegramUserId}@telegram.invalid`;

/**
 * The number that this Telegram account shared at sign-in, kept for the trust rule (ADR 0002). A later sign-in with
 * another number replaces it; a sign-in without a number (the Customer did not consent) leaves it as it is.
 */
async function rememberPhone(db: Database, telegramUserId: number, phone: string): Promise<void> {
  const verifiedAt = now();
  await db
    .insert(telegramPhones)
    .values({ telegramUserId, phone, verifiedAt })
    .onConflictDoUpdate({ target: telegramPhones.telegramUserId, set: { phone, verifiedAt } });
}

/** What the Customer shared of their phone with this site, or null. */
export async function sharedPhone(db: Pick<Database, "select">, telegramUserId: number): Promise<string | null> {
  const [row] = await db
    .select({ phone: telegramPhones.phone })
    .from(telegramPhones)
    .where(eq(telegramPhones.telegramUserId, telegramUserId));
  return row?.phone ?? null;
}

export function telegramConfig(
  options: { db: Database; clientId: string; keys: JWTVerifyGetKey } & Partial<GenericOAuthConfig>,
): GenericOAuthConfig {
  const { db, keys, ...rest } = options;
  return {
    providerId: TELEGRAM_PROVIDER_ID,
    name: "Telegram",
    scopes: ["openid", "profile", "phone"],
    pkce: true,
    // The account is the `id` claim (what the bot and the Mini App store), not `sub`.
    accountSubject: ({ profile }) => String(profile.id),
    async getUserInfo(tokens) {
      if (!tokens.idToken) return null;
      const profile = await verifyTelegramIdToken(tokens.idToken, { keys, clientId: options.clientId, at: now() });
      if (!profile) return null;
      if (profile.phone) await rememberPhone(db, profile.id, profile.phone);
      return {
        id: String(profile.id),
        name: profile.name,
        email: telegramPlaceholderEmail(profile.id),
        emailVerified: false,
      };
    },
    ...rest,
  };
}
