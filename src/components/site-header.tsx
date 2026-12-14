import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AddressLink } from "./address-link";
import { LanguageMenu } from "./language-menu";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { type NavItem, NavPill } from "./site-nav";
import { readCart } from "@/cart/cookie";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locale";
import { pieceCount } from "@/lib/cart";

/** The sticky header of the Customer pages: the logo, the name and the address on the left; the navigation and the language on the right (a burger below 768px). */
export async function SiteHeader() {
  const t = await getTranslations("Header");
  const tLanguage = await getTranslations("LanguageSwitcher");
  const tCart = await getTranslations("Cart");
  const current = await getLocale();
  const locale = isLocale(current) ? current : DEFAULT_LOCALE;
  // The cart actions set the cookie, so the layout renders again and the badge follows.
  const pieces = pieceCount(await readCart());
  const items: NavItem[] = [
    { href: "/asistent", label: t("assistant"), icon: "chat" },
    { href: "/kosik", label: tCart("title"), icon: "cart", count: pieces, ariaLabel: tCart("link", { count: pieces }) },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-cream/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 md:px-7">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href="/" aria-hidden="true" tabIndex={-1} className="shrink-0 text-accent">
            <Logo className="size-8 md:size-10" />
          </Link>
          <div className="flex min-w-0 flex-col items-start">
            <Link href="/" className="font-serif text-[22px] font-semibold leading-tight">
              {t("name")}
            </Link>
            <AddressLink title={t("map")} />
          </div>
        </div>

        <nav aria-label={t("nav")} className="hidden items-center gap-1 md:flex">
          {items.map((item) => (
            <NavPill key={item.href} item={item} />
          ))}
          <LanguageMenu locale={locale} label={tLanguage("label")} />
        </nav>

        <div className="md:hidden">
          <MobileMenu
            items={items}
            locale={locale}
            labels={{ menu: t("menu"), close: t("close"), language: tLanguage("label"), map: t("map") }}
          />
        </div>
      </div>
    </header>
  );
}
