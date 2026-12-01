"use client";

import { signIn } from "@/identity/actions";
import type { SignInProvider } from "@/identity/identity";

/**
 * One "Přihlásit se přes ..." button. The server action gives the address to go to, and the browser goes there with a
 * full page load (see `signIn`: a soft navigation would lose the session cookie of our own fake provider).
 */
export function SignInButton({
  provider,
  className,
  children,
}: {
  provider: SignInProvider;
  className: string;
  children: React.ReactNode;
}) {
  async function submit(formData: FormData) {
    window.location.assign(await signIn(formData));
  }
  return (
    <form action={submit}>
      <input type="hidden" name="provider" value={provider} />
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
