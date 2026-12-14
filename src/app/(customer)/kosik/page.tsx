import { headers } from "next/headers";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { readCart } from "@/cart/cookie";
import { BOX, BOX_HEADING, CartPart } from "@/components/cart-part";
import { CheckoutForm } from "@/components/checkout-form";
import { CustomerSignIn } from "@/components/customer-sign-in";
import { loadAvailabilityInput } from "@/db/availability";
import { getMenu } from "@/db/menu";
import { getCustomer } from "@/identity/customer";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { pickupOptions } from "@/i18n/pickup-options";
import { formatPrice } from "@/i18n/price";
import { BOOKABLE_DAYS, planCart } from "@/lib/availability";
import { BAKERY_PHONE } from "@/lib/bakery";
import { now, pragueDate, pragueTime } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { CARD_MIN_MINOR } from "@/payments/amounts";
import { loadSettings } from "@/settings/service";

// The Cart depends on the request's language, the time and the cookie: never prerender it.
export const dynamic = "force-dynamic";

/**
 * The Cart page: on the left one box per part of the Cart (its lines and pickup), on the right the sign-in and, for each part
 * that can be reserved, a contact box with the checkout form. On a phone the columns stack in that order. Each part is
 * reserved on its own.
 */
export default async function CartPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const locale = await getLocale();
  const t = await getTranslations("Cart");
  const tCheckout = await getTranslations("Checkout");
  const { db, identity, card, turnstile } = getServices();
  const at = now();
  const [menu, input, state, customer, { error }] = await Promise.all([
    getMenu(db, locale),
    loadAvailabilityInput(db, at),
    readCart(),
    getCustomer(await headers()),
    searchParams,
  ]);
  const products = new Map(menu.flatMap((category) => category.products).map((p) => [p.id, p]));
  const format = await getPickupFormatter(locale, pragueDate(input.now));
  const options = pickupOptions(input, format);

  // The card option: Stripe is set up and the total is from 15 Kč to the most that can be paid in advance.
  const prepaidMax = card.available ? (await loadSettings(db)).prepaidTotalMinor : 0;

  const checkoutLabels = {
    name: tCheckout("name"),
    phone: tCheckout("phone"),
    phoneHint: tCheckout("phoneHint"),
    note: tCheckout("note"),
    submit: tCheckout("submit"),
    submitting: tCheckout("submitting"),
    invalidName: tCheckout("invalidName"),
    invalidPhone: tCheckout("invalidPhone"),
    invalidNote: tCheckout("invalidNote"),
    invalidCart: tCheckout("invalidCart"),
    turnstile: tCheckout("turnstile"),
    telegram: tCheckout("telegram"),
    rateLimited: tCheckout("rateLimited"),
    callUs: tCheckout("callUs", { phone: BAKERY_PHONE }),
    raced: tCheckout("raced"),
    nowhere: tCheckout("nowhere", { days: BOOKABLE_DAYS }),
    failed: tCheckout("failed"),
    payByCard: tCheckout("payByCard"),
    total: t("total"),
  };

  const parts = state.carts.map((cart, cartIndex) => {
    const plan = planCart(input, cart.lines, cart.pickup);
    const total = cart.lines.reduce((sum, l) => sum + (products.get(l.productId)?.priceMinor ?? 0) * l.quantity, 0);

    let cardHint: string | undefined;
    if (card.available && total >= CARD_MIN_MINOR && total <= prepaidMax) {
      const cutoffs = plan.lines.flatMap((line) => (line.run ? [line.run.cutoffAt] : []));
      const earliest = cutoffs.length > 0 ? new Date(Math.min(...cutoffs.map((c) => c.getTime()))) : null;
      const refund =
        earliest === null
          ? ""
          : earliest > input.now
            ? tCheckout("payRefund", { when: format.when({ date: pragueDate(earliest), time: pragueTime(earliest) }) })
            : tCheckout("payRefundLate");
      cardHint = [tCheckout("payHint", { limit: formatPrice(prepaidMax, locale) }), refund].filter(Boolean).join(" ");
    }

    // Only a part with a pickup, whose every line fits at it, can be reserved.
    const reservable = plan.pickup !== null && plan.lines.every((line) => line.ok);
    return { cartIndex, plan, total, cardHint, reservable };
  });

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
      <div className="mx-auto w-full max-w-[1100px]">
        <h1 className="mb-6 font-serif text-[30px] font-semibold md:text-[40px]">{t("title")}</h1>
        <div className="grid gap-6 md:grid-cols-[1.3fr_1fr] md:items-start">
          <div className="space-y-4">
            {parts.length === 0 && (
              <section className={BOX}>
                <p>{t("empty")}</p>
                <Link
                  href="/"
                  className="mt-4 inline-flex min-h-[46px] items-center rounded-xl bg-accent px-5 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover"
                >
                  {t("back")}
                </Link>
              </section>
            )}
            {parts.map(({ cartIndex, plan, total }) => (
              <CartPart
                key={cartIndex}
                cartIndex={cartIndex}
                partCount={parts.length}
                plan={plan}
                total={total}
                products={products}
                options={options}
                format={format}
                locale={locale}
              />
            ))}
          </div>

          <div className="space-y-4">
            <CustomerSignIn customer={customer} providers={identity.providers} failed={error !== undefined} />
            {/* Each form keeps its place (the key is the part's index) when the pickup moves, so what was typed survives. */}
            {parts.map(({ cartIndex, plan, total, cardHint, reservable }) => {
              const { pickup } = plan;
              if (!reservable || !pickup) return null;
              const heading =
                parts.length > 1
                  ? `${tCheckout("contact")} · ${t("reservation", { number: cartIndex + 1 })}`
                  : tCheckout("contact");
              return (
                <section key={cartIndex} aria-labelledby={`contact-${cartIndex}`} className={BOX}>
                  <h2 id={`contact-${cartIndex}`} className={BOX_HEADING}>
                    {heading}
                  </h2>
                  <CheckoutForm
                    cartIndex={cartIndex}
                    date={pickup.date}
                    time={pickup.time}
                    turnstile={turnstile.widget}
                    locale={locale}
                    labels={checkoutLabels}
                    defaultName={customer?.name}
                    defaultPhone={customer?.phone ?? undefined}
                    cardHint={cardHint}
                    total={formatPrice(total, locale)}
                  />
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
