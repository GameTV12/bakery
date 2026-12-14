import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { addToCart, changeQuantity, removeLine } from "@/cart/actions";
import { readCart } from "@/cart/cookie";
import { AssistantChat } from "@/components/assistant-chat";
import { MenuGrid } from "@/components/menu-grid";
import { loadAvailabilityInput } from "@/db/availability";
import { getMenu } from "@/db/menu";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { BOOKABLE_DAYS, earliestPickup } from "@/lib/availability";
import { pieceCount } from "@/lib/cart";
import { now, pragueDate } from "@/lib/clock";
import type { MenuItem } from "@/lib/menu-filter";
import { getServices } from "@/lib/services";

// The menu depends on the request's language, the time and the cart: never prerender it.
export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const locale = await getLocale();
  const t = await getTranslations("Menu");
  const tCart = await getTranslations("Cart");
  const { db } = getServices();
  const at = now();
  const [menu, input, cart] = await Promise.all([getMenu(db, locale), loadAvailabilityInput(db, at), readCart()]);
  const format = await getPickupFormatter(locale, pragueDate(at));
  const pieces = pieceCount(cart);
  const messages = await getMessages();
  // Every line of every cart, with the cart's index: the assistant's cards change the cart through it.
  const lines = cart.carts.flatMap((c, cartIndex) => c.lines.map((l) => ({ cart: cartIndex, ...l })));
  // One flat list in menu order, each Product with its Category and its earliest pickup, already in words.
  const items: MenuItem[] = menu.flatMap((category) =>
    category.products.map((product) => {
      const earliest = earliestPickup(input, [{ productId: product.id, quantity: 1 }]);
      return {
        id: product.id,
        name: product.name,
        description: product.description,
        priceMinor: product.priceMinor,
        photo: product.photo,
        category: { slug: category.slug, name: category.name },
        earliest: earliest ? t("earliest", { when: format.when(earliest) }) : null,
      };
    }),
  );
  const categories = menu.map((category) => ({ slug: category.slug, name: category.name }));

  return (
    <>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <NextIntlClientProvider messages={{ Assistant: messages.Assistant, ProductPhoto: messages.ProductPhoto }}>
          <AssistantChat
            endpoint="/api/assistant"
            actions={{ add: addToCart, set: changeQuantity, remove: removeLine }}
            lines={lines}
            voice={getServices().speech.available}
          />
        </NextIntlClientProvider>
        <h1 className="mb-6 font-serif text-[30px] font-semibold md:text-[40px]">{t("title")}</h1>
        {menu.length === 0 && <p>{t("empty")}</p>}
        {menu.length > 0 && (
          <NextIntlClientProvider
            messages={{
              Menu: messages.Menu,
              ProductPhoto: messages.ProductPhoto,
              Cart: { pieces: messages.Cart.pieces, decrease: messages.Cart.decrease, increase: messages.Cart.increase },
            }}
          >
            <MenuGrid items={items} categories={categories} cart={cart} locale={locale} bookableDays={BOOKABLE_DAYS} />
          </NextIntlClientProvider>
        )}
      </main>

      {pieces > 0 && (
        // The Cart is its own page; ticket 05 replaces this link with the floating Cart widget.
        <Link
          href="/kosik"
          className="fixed bottom-4 right-4 z-10 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white shadow-float transition-colors duration-150 hover:bg-accent-hover"
        >
          {tCart("link", { count: pieces })}
        </Link>
      )}
    </>
  );
}
