import { authBaseUrl } from "../../src/lib/auth-url";
import type { createAuth } from "../../src/lib/auth";

/**
 * A Customer who signs in with a fake provider, through Better Auth's own endpoints: the sign-in is started, the
 * redirect to the "provider" (our own callback, see src/identity/fake.ts) is followed with the state cookie, and the
 * session cookie of the answer is returned.
 */

type Auth = Pick<ReturnType<typeof createAuth>, "handler">;

export const BASE_URL = authBaseUrl();

/** The `cookie` request header for the cookies that a response sets. */
export function cookieOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((setCookie) => setCookie.split(";")[0])
    .filter((pair) => !pair.endsWith("="))
    .join("; ");
}

/** Starts the sign-in with a provider: the answer of Better Auth and the cookies it set. */
export function startSignIn(auth: Auth, provider: string, extra: Record<string, unknown> = {}) {
  return auth.handler(
    new Request(`${BASE_URL}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE_URL },
      body: JSON.stringify({ provider, callbackURL: "/", errorCallbackURL: "/?error=sign_in", ...extra }),
    }),
  );
}

/**
 * The whole sign-in. `callback` is the response of the callback endpoint (a redirect: to "/" when it worked, to the error
 * address when it did not), and `cookie` the header of the session it opened, empty when it opened none.
 */
export async function signInWith(auth: Auth, provider: string): Promise<{ callback: Response; cookie: string }> {
  const started = await startSignIn(auth, provider);
  const { url } = (await started.json()) as { url: string };
  const callback = await auth.handler(new Request(url, { headers: { cookie: cookieOf(started) } }));
  return { callback, cookie: cookieOf(callback) };
}
