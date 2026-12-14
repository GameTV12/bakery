import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { addToCart, changeQuantity, removeLine } from "@/cart/actions";
import { readCart } from "@/cart/cookie";
import { FloatingWidgets, type WidgetLine } from "@/components/floating-widgets";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getMenu } from "@/db/menu";
import { formatPrice } from "@/i18n/price";
import { isLocale, DEFAULT_LOCALE } from "@/i18n/locale";
import { pieceCount } from "@/lib/cart";
import { getServices } from "@/lib/services";

/** The Customer pages (the menu, the Cart, the assistant and the Reservation page) share the header, the footer and the floating Cart and chat widgets. Staff pages have their own. */
export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const current = await getLocale();
  const locale = isLocale(current) ? current : DEFAULT_LOCALE;
  const cart = await readCart();
  const messages = await getMessages();
  const { db, speech } = getServices();

  // The Products of the Cart, only when it has lines: the widget lists them in the order of the Cart's parts.
  const products = new Map(
    cart.carts.length === 0 ? [] : (await getMenu(db, locale)).flatMap((category) => category.products).map((p) => [p.id, p]),
  );
  const lines: WidgetLine[] = cart.carts.flatMap((part, partIndex) =>
    part.lines.flatMap((line) => {
      const product = products.get(line.productId);
      if (!product) return [];
      return [
        {
          cartIndex: partIndex,
          productId: line.productId,
          name: product.name,
          photo: product.photo,
          quantity: line.quantity,
          unitPrice: formatPrice(product.priceMinor, locale),
          lineTotal: formatPrice(product.priceMinor * line.quantity, locale),
        },
      ];
    }),
  );
  const total = cart.carts.reduce(
    (sum, part) => sum + part.lines.reduce((s, l) => s + (products.get(l.productId)?.priceMinor ?? 0) * l.quantity, 0),
    0,
  );

  return (
    <div className="flex flex-1 flex-col font-sans text-[15px]">
      <SiteHeader />
      {children}
      <SiteFooter />
      <NextIntlClientProvider
        messages={{
          Assistant: messages.Assistant,
          ProductPhoto: messages.ProductPhoto,
          Header: { assistant: messages.Header.assistant, close: messages.Header.close },
          Widgets: messages.Widgets,
          Cart: {
            title: messages.Cart.title,
            link: messages.Cart.link,
            pieces: messages.Cart.pieces,
            decrease: messages.Cart.decrease,
            increase: messages.Cart.increase,
            remove: messages.Cart.remove,
            total: messages.Cart.total,
            empty: messages.Cart.empty,
          },
        }}
      >
        <FloatingWidgets
          lines={lines}
          pieces={pieceCount(cart)}
          total={formatPrice(total, locale)}
          actions={{ add: addToCart, set: changeQuantity, remove: removeLine }}
          voice={speech.available}
        />
      </NextIntlClientProvider>
    </div>
  );
}
