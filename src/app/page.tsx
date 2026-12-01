import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { addToCart, changeQuantity, removeLine } from "@/cart/actions";
import { readCart } from "@/cart/cookie";
import { AssistantChat } from "@/components/assistant-chat";
import { CartSection } from "@/components/cart-section";
import { CustomerSignIn } from "@/components/customer-sign-in";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ProductPhoto } from "@/components/product-photo";
import { loadAvailabilityInput } from "@/db/availability";
import { getMenu } from "@/db/menu";
import { getCustomer } from "@/identity/customer";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { formatPrice } from "@/i18n/price";
import { BOOKABLE_DAYS, earliestPickup } from "@/lib/availability";
import { pieceCount } from "@/lib/cart";
import { now, pragueDate } from "@/lib/clock";
import { getServices } from "@/lib/services";

// The menu depends on the request's language, the time and the cart: never prerender it.
export const dynamic = "force-dynamic";

export default async function MenuPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const locale = await getLocale();
  const tHeader = await getTranslations("Header");
  const t = await getTranslations("Menu");
  const tCart = await getTranslations("Cart");
  const { db, identity } = getServices();
  const at = now();
  const [menu, input, cart, customer, { error }] = await Promise.all([
    getMenu(db, locale),
    loadAvailabilityInput(db, at),
    readCart(),
    getCustomer(await headers()),
    searchParams,
  ]);
  const format = await getPickupFormatter(locale, pragueDate(at));
  const products = new Map(menu.flatMap((category) => category.products).map((p) => [p.id, p]));
  const pieces = pieceCount(cart);
  const messages = await getMessages();
  // Every line of every cart, with the cart's index: the assistant's cards change the cart through it.
  const lines = cart.carts.flatMap((c, cartIndex) => c.lines.map((l) => ({ cart: cartIndex, ...l })));

  return (
    <>
      <header className="border-b border-amber-200 bg-white px-4 py-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-2xl font-bold text-amber-900">{tHeader("name")}</p>
            <p className="text-sm text-stone-600">{tHeader("tagline")}</p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            <LanguageSwitcher />
            <CustomerSignIn customer={customer} providers={identity.providers} failed={error !== undefined} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <NextIntlClientProvider messages={{ Assistant: messages.Assistant, ProductPhoto: messages.ProductPhoto }}>
          <AssistantChat
            endpoint="/api/assistant"
            actions={{ add: addToCart, set: changeQuantity, remove: removeLine }}
            lines={lines}
            voice={getServices().speech.available}
          />
        </NextIntlClientProvider>
        <h1 className="mb-6 text-3xl font-bold">{t("title")}</h1>
        {menu.length === 0 && <p>{t("empty")}</p>}
        {menu.map((category) => (
          <section key={category.id} className="mb-8">
            <h2 className="mb-3 text-xl font-semibold text-amber-900">{category.name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {category.products.map((product) => {
                const earliest = earliestPickup(input, [{ productId: product.id, quantity: 1 }]);
                return (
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
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-4">
                      <p className="text-sm text-stone-700">
                        {earliest ? t("earliest", { when: format.when(earliest) }) : t("unavailable", { days: BOOKABLE_DAYS })}
                      </p>
                      {earliest && (
                        <form action={addToCart}>
                          <input type="hidden" name="product" value={product.id} />
                          <button
                            type="submit"
                            className="rounded bg-amber-800 px-3 py-1.5 text-sm text-white hover:bg-amber-900"
                          >
                            {t("add")}
                          </button>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <CartSection
          state={cart}
          input={input}
          products={products}
          locale={locale}
          turnstile={getServices().turnstile.widget}
          prefill={customer && { name: customer.name, phone: customer.phone }}
        />
      </main>

      {pieces > 0 && (
        <a
          href="#kosik"
          className="fixed bottom-4 right-4 z-10 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white shadow-lg hover:bg-amber-900"
        >
          {tCart("link", { count: pieces })}
        </a>
      )}
    </>
  );
}
