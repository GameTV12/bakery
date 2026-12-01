/**
 * How Customers sign in on the website: Google, and Telegram (OpenID Connect, with the phone number the Customer agrees
 * to share). The real identity offers a provider only when its keys are set. Better Auth gets what it needs from here
 * (`createAuth` in src/lib/auth.ts), and the page asks which providers to show. The fake one (`fake.ts`) serves tests and
 * Playwright without any network.
 */

import type { GenericOAuthConfig } from "better-auth/plugins";
import { createRemoteJWKSet } from "jose";
import type { Database } from "@/db/client";
import type { Env } from "@/lib/container";
import { telegramConfig } from "./telegram-provider";

export type SignInProvider = "google" | "telegram";

export type Identity = {
  /** The providers that are configured, in the order the page shows them. */
  providers: readonly SignInProvider[];
  /** Better Auth's `socialProviders` option. */
  socialProviders: { google?: { clientId: string; clientSecret: string } };
  /** The configs of Better Auth's generic OAuth plugin. */
  oauth: GenericOAuthConfig[];
};

/** Nothing to sign in with. */
export const NO_IDENTITY: Identity = { providers: [], socialProviders: {}, oauth: [] };

const TELEGRAM_ORIGIN = "https://oauth.telegram.org";

/**
 * The real providers of the keys in `env`. Google is Better Auth's own provider (the scopes openid, email, profile).
 * Telegram is configured by hand, with no discovery document, so nothing is fetched when the server starts: the keys of
 * its ID tokens are fetched (and cached) when the first Customer signs in.
 */
export function createRealIdentity(db: Database, env: Env = process.env): Identity {
  const providers: SignInProvider[] = [];
  const identity: Identity = { providers, socialProviders: {}, oauth: [] };

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.push("google");
    identity.socialProviders.google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
  }
  if (env.TELEGRAM_LOGIN_CLIENT_ID && env.TELEGRAM_LOGIN_CLIENT_SECRET) {
    providers.push("telegram");
    identity.oauth.push(
      telegramConfig({
        db,
        clientId: env.TELEGRAM_LOGIN_CLIENT_ID,
        clientSecret: env.TELEGRAM_LOGIN_CLIENT_SECRET,
        keys: createRemoteJWKSet(new URL(`${TELEGRAM_ORIGIN}/.well-known/jwks.json`)),
        authorizationUrl: `${TELEGRAM_ORIGIN}/auth`,
        tokenUrl: `${TELEGRAM_ORIGIN}/token`,
        tokenEndpointAuth: { method: "client_secret_basic" },
      }),
    );
  }
  return identity;
}
