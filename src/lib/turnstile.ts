/**
 * Cloudflare Turnstile: the bot check on web checkout. `verify` says whether the token the widget
 * produced is genuine. The real verifier fails closed; the fake one serves Playwright and tests.
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** What the checkout form needs to show the check: Cloudflare's widget with this site key, or in fakes mode no widget at all. */
export type TurnstileWidget = { fake: true } | { fake: false; siteKey: string };

export type Turnstile = {
  verify(token: string, ip: string): Promise<boolean>;
  widget: TurnstileWidget;
};

/** The one token the fake verifier accepts. The checkout form sends it in fakes mode (no widget). */
export const FAKE_TURNSTILE_TOKEN = "fake-turnstile-token";

/**
 * Asks Cloudflare. A missing secret, an empty token, a network error and any answer that is not a
 * clear success all give false, and without a secret or a token nothing is sent at all.
 */
export function createRealTurnstile(
  { secret, siteKey }: { secret: string | undefined; siteKey: string | undefined },
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Turnstile {
  return {
    widget: { fake: false, siteKey: siteKey ?? "" },
    async verify(token, ip) {
      if (!secret || !token) return false;
      try {
        const response = await fetchFn(VERIFY_URL, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ secret, response: token, remoteip: ip }).toString(),
        });
        const answer = (await response.json()) as { success?: unknown };
        return response.ok && answer.success === true;
      } catch {
        return false;
      }
    },
  };
}

export function createFakeTurnstile(): Turnstile {
  return { widget: { fake: true }, verify: async (token) => token === FAKE_TURNSTILE_TOKEN };
}
