import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import type { Database } from "@/db/client";
import * as schema from "@/db/schema";
import { type Env } from "./container";
import { getServices } from "./services";

/**
 * The address cookies and origin checks are built for. In production it is the public address
 * (PRODUCTION_URL) and its absence is an error: a production server must never fall back to
 * localhost. Elsewhere it is BETTER_AUTH_URL (the e2e server) or the local dev server.
 */
export function authBaseUrl(env: Env = process.env): string {
  if (env.VERCEL_ENV === "production") {
    if (!env.PRODUCTION_URL) throw new Error("PRODUCTION_URL is not set: Better Auth needs the public address in production");
    return env.PRODUCTION_URL;
  }
  return env.BETTER_AUTH_URL || "http://localhost:3000";
}

/**
 * Better Auth on our Postgres. Sign-up is off: the demo owner comes from the seed. The secret
 * comes from BETTER_AUTH_SECRET (Better Auth refuses its built-in default in production).
 */
export function createAuth(db: Database) {
  return betterAuth({
    baseURL: authBaseUrl(),
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    user: {
      additionalFields: {
        // "owner" for the demo owner. Customers who sign in later have no role.
        role: { type: "string", required: false, input: false },
      },
    },
    // Lets server actions set the session cookie. It must be the last plugin.
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/** The app's one Better Auth instance, built on the first call from the container's database. */
export function getAuth() {
  instance ??= createAuth(getServices().db);
  return instance;
}
