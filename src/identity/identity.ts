/**
 * How Customers sign in on the website: with Google. The real identity offers it only when its keys are set. Better Auth
 * gets what it needs from here (`createAuth` in src/lib/auth.ts), and the page asks which providers to show. The fake one
 * (`fake.ts`) serves tests and Playwright without any network.
 */

import type { GenericOAuthConfig } from "better-auth/plugins";
import type { Env } from "@/lib/container";

export type SignInProvider = "google";

export type Identity = {
  /** The providers that are configured, in the order the page shows them. */
  providers: readonly SignInProvider[];
  /** Better Auth's `socialProviders` option. */
  socialProviders: { google?: { clientId: string; clientSecret: string } };
  /** The configs of Better Auth's generic OAuth plugin (only the fake identity has any). */
  oauth: GenericOAuthConfig[];
};

/** Nothing to sign in with. */
export const NO_IDENTITY: Identity = { providers: [], socialProviders: {}, oauth: [] };

/** The real providers of the keys in `env`. Google is Better Auth's own provider (the scopes openid, email, profile). */
export function createRealIdentity(env: Env = process.env): Identity {
  const providers: SignInProvider[] = [];
  const identity: Identity = { providers, socialProviders: {}, oauth: [] };

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.push("google");
    identity.socialProviders.google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
  }
  return identity;
}
