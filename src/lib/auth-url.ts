import { type Env } from "./container";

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
