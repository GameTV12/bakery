import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { genericOAuth } from "better-auth/plugins";
import type { Database } from "@/db/client";
import * as schema from "@/db/schema";
import type { Identity } from "@/identity/identity";
import { authBaseUrl } from "./auth-url";
import { getServices } from "./services";

/**
 * Every Better Auth endpoint that the app does not need over HTTP. The mounted handler (`/api/auth/[...all]`) answers all
 * of them, and the demo Staff password is public: anybody could revoke every session, change the password, rename the
 * owner or read the IP addresses of other visitors from `/list-sessions`. The app calls these server-side through
 * `auth.api.*`, which `disabledPaths` does not touch; over HTTP only the sign-in flows stay (`/sign-in/social`,
 * the callbacks with a parameter, `/get-session`, `/sign-out`, `/error`, `/ok`). The test in
 * src/identity/sign-in.test.ts fails when a Better Auth upgrade adds an endpoint that is neither here nor open, or
 * drops one that is listed here.
 */
const DISABLED_PATHS = [
  "/sign-in/email",
  "/sign-up/email",
  "/change-email",
  "/change-password",
  "/delete-user",
  "/delete-user/callback",
  "/update-user",
  "/update-session",
  "/verify-password",
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/link-social",
  "/list-accounts",
  "/unlink-account",
  "/account-info",
  "/get-access-token",
  "/refresh-token",
  "/request-password-reset",
  "/reset-password",
  "/send-verification-email",
  "/verify-email",
];

/**
 * Better Auth on our Postgres. Sign-up with a password is off: the demo owner comes from the seed. Customers sign in
 * with the providers of `identity` (Google, Telegram). The secret comes from BETTER_AUTH_SECRET (Better Auth refuses its
 * built-in default in production).
 */
export function createAuth(db: Database, identity: Identity) {
  return betterAuth({
    baseURL: authBaseUrl(),
    disabledPaths: DISABLED_PATHS,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    socialProviders: identity.socialProviders,
    // Never link accounts by e-mail address. A Google account whose address is the owner's (or another Customer's) must
    // not get into that user: Staff and the trust rule (ADR 0002) belong to the user, not to an address anyone can claim.
    account: { accountLinking: { enabled: false } },
    user: {
      additionalFields: {
        // "owner" for the demo owner. Customers who sign in have no role.
        role: { type: "string", required: false, input: false },
      },
    },
    plugins: [
      ...(identity.oauth.length > 0 ? [genericOAuth({ config: identity.oauth })] : []),
      // Lets server actions set the session cookie. It must be the last plugin.
      nextCookies(),
    ],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/** The app's one Better Auth instance, built on the first call from the container's database and identity. */
export function getAuth() {
  const { db, identity } = getServices();
  instance ??= createAuth(db, identity);
  return instance;
}
