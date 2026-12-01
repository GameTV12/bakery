/**
 * The SameSite part of the options of the cart cookie and the language cookie. Telegram Web (web.telegram.org) shows the
 * Mini App in an iframe, a third-party context, where a SameSite=Lax cookie is neither sent nor stored. On Vercel (HTTPS
 * always) the cookies are None, Secure and Partitioned (CHIPS: kept per top-level site, so not a tracking cookie).
 * Elsewhere, on plain http://localhost, a Secure cookie would not work, and Lax is enough.
 */
export function sameSiteOptions(
  env: Record<string, string | undefined> = process.env,
): { sameSite: "lax" } | { sameSite: "none"; secure: true; partitioned: true } {
  return env.VERCEL_ENV ? { sameSite: "none", secure: true, partitioned: true } : { sameSite: "lax" };
}
