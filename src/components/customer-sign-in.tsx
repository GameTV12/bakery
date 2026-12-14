import { getTranslations } from "next-intl/server";
import { signOut } from "@/identity/actions";
import type { SignedInCustomer } from "@/identity/customer";
import type { SignInProvider } from "@/identity/identity";
import { SignInButton } from "./sign-in-button";

/**
 * The sign-in of the website, a `soft` box at the top of the Cart page's right column: "Přihlaste se, nebo pokračujte jako
 * host" with one white pill per configured provider, or the Customer's name and "Odhlásit se". It comes back to the Cart page
 * (see `src/identity/actions.ts`). Inside the Telegram Mini App the Customer is known already, so it is hidden there
 * (`html[data-telegram]` in globals.css). With `failed` the page was opened after a sign-in that did not work.
 */
export async function CustomerSignIn({
  customer,
  providers,
  failed,
}: {
  customer: SignedInCustomer | null;
  providers: readonly SignInProvider[];
  failed: boolean;
}) {
  if (!customer && providers.length === 0 && !failed) return null;
  const t = await getTranslations("SignIn");
  const pill =
    "min-h-10 rounded-full border border-line bg-card px-4 text-sm font-medium transition-colors duration-150 hover:border-accent";

  return (
    <section
      aria-label={t("label")}
      data-customer-sign-in
      className="rounded-[14px] border border-soft-ink/15 bg-soft p-5 text-soft-ink"
    >
      {customer ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-medium">{customer.name}</p>
          <form action={signOut}>
            <button type="submit" className={`${pill} text-ink`}>
              {t("signOut")}
            </button>
          </form>
        </div>
      ) : (
        <>
          <p className="mb-3 font-medium">{t("prompt")}</p>
          <div className="flex flex-wrap gap-2">
            {providers.map((provider) => (
              <SignInButton key={provider} provider={provider} className={`${pill} text-ink`}>
                {t(provider)}
              </SignInButton>
            ))}
          </div>
        </>
      )}
      {failed && !customer && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-800">
          {t("failed")}
        </p>
      )}
    </section>
  );
}
