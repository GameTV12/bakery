import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { RunLine } from "@/components/run-line";
import { SettingsNav } from "@/components/settings-nav";
import { StaffHeader } from "@/components/staff-header";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { getServices } from "@/lib/services";
import { listSchedule } from "@/schedule/service";
import { requireStaff } from "@/staff/guard";
import { schedulePath } from "@/staff/paths";

// The settings show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – standardní rozvrh", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function SchedulePage() {
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(schedulePath());

  const t = await getTranslations("Schedule");
  const schedule = await listSchedule(getServices().db, LOCALE);

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("title")}</h1>
        <SettingsNav current="schedule" />
        <p className="mb-6 text-ink">{t("hint")}</p>

        <div className="space-y-8">
          {schedule.map((category) => (
            <section key={category.categoryId} aria-labelledby={`category-${category.categoryId}`}>
              <h2 id={`category-${category.categoryId}`} className="mb-2 text-xl font-semibold text-ink">
                {category.category}
              </h2>
              <ul className="space-y-2">
                {category.products.map((product) => (
                  <li key={product.id} className="rounded-xl border border-line bg-card p-3">
                    <p className="text-lg font-semibold">{product.name}</p>
                    {product.runs.length === 0 ? (
                      <p className="text-muted">{t("none")}</p>
                    ) : (
                      <ul>
                        {product.runs.map((run) => (
                          <li key={run.id}>
                            <RunLine run={run} madeToOrder={product.madeToOrder} />
                          </li>
                        ))}
                      </ul>
                    )}
                    <Link
                      href={schedulePath(product.id)}
                      aria-label={t("editProduct", { name: product.name })}
                      className="mt-2 inline-flex min-h-12 items-center text-accent underline"
                    >
                      {t("edit")}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
