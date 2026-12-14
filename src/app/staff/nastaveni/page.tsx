import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { listCatalog } from "@/catalog/service";
import { SettingsNav } from "@/components/settings-nav";
import { StaffHeader } from "@/components/staff-header";
import { BADGE } from "@/components/staff-look";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { newProductPath, productPath, settingsPath } from "@/staff/paths";

// The settings show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – výrobky", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function ProductsPage() {
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(settingsPath());

  const t = await getTranslations("Products");
  const catalog = await listCatalog(getServices().db);

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("title")}</h1>
        <SettingsNav current="products" />
        <p className="mb-4 text-ink">{t("hint")}</p>
        <p className="mb-6">
          <Link href={newProductPath()} className="inline-flex min-h-12 items-center rounded-xl bg-accent px-5 py-2 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover">
            {t("add")}
          </Link>
        </p>

        <div className="space-y-8">
          {catalog.map((category) => (
            <section key={category.id} aria-labelledby={`category-${category.id}`}>
              <h2 id={`category-${category.id}`} className="mb-2 text-xl font-semibold text-ink">
                {category.name}
              </h2>
              {category.products.length === 0 && <p className="text-muted">{t("empty")}</p>}
              <ul className="space-y-2">
                {category.products.map((product) => (
                  <li key={product.id} className="overflow-hidden rounded-xl border border-line bg-card">
                    <Link href={productPath(product.id)} className="block p-3 transition-colors duration-150 hover:bg-soft">
                      <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <strong className="text-lg">{product.name}</strong>
                        <span>{formatPrice(product.priceMinor, LOCALE)}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-accent underline">{t("edit")}</span>
                        {product.madeToOrder && <span className={BADGE}>{t("madeToOrder")}</span>}
                        {product.missing.length > 0 && (
                          <span className={BADGE}>{t("missing", { languages: product.missing.map((l) => l.toUpperCase()).join(", ") })}</span>
                        )}
                        {product.runCount === 0 && <span className={BADGE}>{t("noRuns")}</span>}
                      </span>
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
