import { getLocale, getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ProductPhoto } from "@/components/product-photo";
import { formatPrice } from "@/i18n/price";
import { getMenu } from "@/db/menu";
import { getServices } from "@/lib/services";

// The menu depends on the request's language (and later on the time): never prerender it.
export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const locale = await getLocale();
  const tHeader = await getTranslations("Header");
  const t = await getTranslations("Menu");
  const menu = await getMenu(getServices().db, locale);

  return (
    <>
      <header className="border-b border-amber-200 bg-white px-4 py-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-2xl font-bold text-amber-900">{tHeader("name")}</p>
            <p className="text-sm text-stone-600">{tHeader("tagline")}</p>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-6 text-3xl font-bold">{t("title")}</h1>
        {menu.length === 0 && <p>{t("empty")}</p>}
        {menu.map((category) => (
          <section key={category.id} className="mb-8">
            <h2 className="mb-3 text-xl font-semibold text-amber-900">{category.name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {category.products.map((product) => (
                <li
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-lg bg-white shadow-sm"
                >
                  {product.photo && <ProductPhoto src={product.photo} alt={product.name} />}
                  <div className="flex flex-1 items-start justify-between gap-3 p-4">
                    <div>
                      <h3 className="font-medium">{product.name}</h3>
                      <p className="text-sm text-stone-600">{product.description}</p>
                    </div>
                    <p className="whitespace-nowrap font-semibold">
                      {formatPrice(product.priceMinor, locale)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
