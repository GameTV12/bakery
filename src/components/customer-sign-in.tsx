import { getTranslations } from "next-intl/server";
import { signOut } from "@/identity/actions";
import type { SignedInCustomer } from "@/identity/customer";
import type { SignInProvider } from "@/identity/identity";
import { SignInButton } from "./sign-in-button";

/**
 * The sign-in of the website, just above the Cart on the menu: one button per configured provider, or the Customer's name and "Odhlásit se".
 * Inside the Telegram Mini App the Customer is known already, so it is hidden there (`html[data-telegram]` in
 * globals.css). With `failed` the page was opened after a sign-in that did not work.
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
  const button = "rounded-full border border-stone-300 px-3 py-1 text-sm text-stone-700 hover:bg-amber-100";

  return (
    <section aria-label={t("label")} data-customer-sign-in className="flex flex-wrap items-center gap-2">
      {customer ? (
        <>
          <p className="text-sm font-medium text-stone-800">{customer.name}</p>
          <form action={signOut}>
            <button type="submit" className={button}>
              {t("signOut")}
            </button>
          </form>
        </>
      ) : (
        providers.map((provider) => (
          <SignInButton key={provider} provider={provider} className={button}>
            {t(provider)}
          </SignInButton>
        ))
      )}
      {failed && !customer && (
        <p role="alert" className="w-full text-sm font-medium text-red-800">
          {t("failed")}
        </p>
      )}
    </section>
  );
}
