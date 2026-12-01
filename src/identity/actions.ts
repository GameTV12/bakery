"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { formText as text } from "@/lib/form-data";
import { getServices } from "@/lib/services";
import type { SignInProvider } from "./identity";

/** Where the Customer lands when the sign-in did not work: the page says so. */
const FAILED_PATH = "/?error=sign_in";

/**
 * The "Přihlásit se přes ..." buttons of the website. Only a provider that is configured is accepted. Better Auth gives
 * the address of the provider (and sets the state cookie through `nextCookies`); the Customer comes back to the
 * callback of Better Auth and then to the menu, or to the menu with `?error` when anything went wrong.
 *
 * It gives the address instead of calling `redirect()`: when the address is on our own site (the fake provider of
 * Playwright), Next would run the callback itself on the server and drop the session cookie it sets, so the browser has
 * to make that request itself. `SignInButton` goes there with a full page load.
 */
export async function signIn(formData: FormData): Promise<string> {
  const provider = text(formData, "provider");
  const { identity } = getServices();
  if (!identity.providers.includes(provider as SignInProvider)) return FAILED_PATH;

  try {
    const { url } = await getAuth().api.signInSocial({
      body: { provider, callbackURL: "/", errorCallbackURL: "/" },
      headers: await headers(),
    });
    return url ?? FAILED_PATH;
  } catch (error) {
    // An APIError is a refusal of Better Auth; anything else is a real failure and must surface.
    if (!(error instanceof APIError)) throw error;
    return FAILED_PATH;
  }
}

/** The "Odhlásit se" button. Anyone may sign out. */
export async function signOut(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/");
}
