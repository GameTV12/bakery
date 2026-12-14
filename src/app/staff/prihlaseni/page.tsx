import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { STAFF_ROLES } from "@/staff/roles";
import { getStaffMember } from "@/staff/session";
import { safeStaffPath } from "@/staff/paths";
import { signIn } from "./actions";

export const dynamic = "force-dynamic";

// Not for search engines.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function StaffSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const { next: rawNext, error } = await searchParams;
  const next = safeStaffPath(rawNext);

  // Already signed in as Staff: nothing to do here.
  if (await getStaffMember(await headers(), STAFF_ROLES)) redirect(next);

  const t = await getTranslations("StaffSignIn");
  const field = "mt-1 min-h-[46px] w-full rounded-xl border border-line bg-card px-3 py-2 text-base";

  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-4 py-10">
      <h1 className="mb-2 font-serif text-3xl font-semibold text-ink">{t("title")}</h1>
      <p className="mb-6 text-ink">{t("intro")}</p>

      <form action={signIn} className="space-y-4 rounded-xl border border-line bg-card p-4">
        <input type="hidden" name="next" value={next} />
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-red-800">
            {t("error")}
          </p>
        )}
        <label className="block">
          {t("email")}
          <input type="email" name="email" required autoComplete="username" className={field} />
        </label>
        <label className="block">
          {t("password")}
          <input type="password" name="password" required autoComplete="current-password" className={field} />
        </label>
        <button type="submit" className="w-full rounded-xl bg-accent px-4 py-2 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover">
          {t("submit")}
        </button>
      </form>
    </main>
  );
}
