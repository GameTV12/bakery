import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { StaffHeader } from "@/components/staff-header";
import { instantLabel } from "@/i18n/instant";
import { unmetRequests } from "@/insights/unmet";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { overviewPath, unmetRequestsPath } from "@/staff/paths";

// The list shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – co hledali, ale nepečeme", robots: { index: false, follow: false } };

const DAYS = 90;

export default async function UnmetRequestsPage() {
  const staff = await requireStaff(unmetRequestsPath());

  const t = await getTranslations("Unmet");
  const groups = await unmetRequests(getServices().db, { days: DAYS });

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="overview" />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <h1 className="mb-3 text-3xl font-bold">{t("title")}</h1>
        <p className="mb-4 text-stone-700">{t("hint")}</p>

        {groups.length === 0 ? (
          <p data-testid="unmet-empty">{t("empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="mb-6 w-full border-collapse text-left" data-testid="unmet-requests">
              <thead>
                <tr className="border-b border-stone-300">
                  <th className="py-1 pr-3">{t("phrase")}</th>
                  <th className="py-1 pr-3 text-right">{t("count")}</th>
                  <th className="py-1 pr-3">{t("languages")}</th>
                  <th className="py-1 pr-3">{t("last")}</th>
                  <th className="py-1">{t("examples")}</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <tr key={group.phrase} className="border-b border-stone-200 align-top" data-testid="unmet-row">
                    <td className="py-1 pr-3 font-semibold">{group.phrase}</td>
                    <td className="py-1 pr-3 text-right">{group.count}</td>
                    <td className="py-1 pr-3">{group.languages.join(", ")}</td>
                    <td className="py-1 pr-3 whitespace-nowrap">{instantLabel(group.last, null)}</td>
                    <td className="py-1 text-stone-700">{group.descriptions.join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-6">
          <Link href={overviewPath()} className="text-amber-900 underline">
            {t("overview")}
          </Link>
        </p>
      </main>
    </>
  );
}
