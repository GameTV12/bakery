import { getTranslations } from "next-intl/server";
import { changeQuantity, removeLine, splitCart } from "@/cart/actions";
import type { MenuProduct } from "@/db/menu";
import type { Locale } from "@/i18n/locale";
import { getPickupFormatter } from "@/i18n/pickup-format";
import { formatPrice } from "@/i18n/price";
import { lineWarning, pickupOptions } from "@/i18n/pickup-options";
import { type AvailabilityInput, BOOKABLE_DAYS, planCart } from "@/lib/availability";
import { type CartState, MAX_QUANTITY } from "@/lib/cart";
import { pragueDate, pragueTime } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { CARD_MIN_MINOR } from "@/payments/amounts";
import { loadSettings } from "@/settings/service";
import { BAKERY_PHONE } from "@/lib/bakery";
import { CheckoutForm } from "./checkout-form";
import { PickupForm } from "./pickup-form";
import type { TurnstileWidget } from "@/lib/turnstile";

type Props = {
  state: CartState;
  input: AvailabilityInput;
  products: Map<number, MenuProduct>;
  locale: Locale;
  turnstile: TurnstileWidget;
  /** The signed-in Customer's name and phone (null: nothing known), put into the checkout form. */
  prefill?: { name: string; phone: string | null } | null;
};

/**
 * One button of a line, in its own form. (A button with a function as formAction loses its own
 * name and value, so the quantity travels in a hidden field instead.)
 */
function LineButton(props: {
  action: (formData: FormData) => Promise<void>;
  cart: number;
  product: number;
  quantity?: number;
  disabled?: boolean;
  /** Accessible name, for a button that shows a symbol. */
  label?: string;
  /** Styled as a text link instead of a square button. */
  asLink?: boolean;
  children: React.ReactNode;
}) {
  return (
    <form action={props.action}>
      <input type="hidden" name="cart" value={props.cart} />
      <input type="hidden" name="product" value={props.product} />
      {props.quantity !== undefined && <input type="hidden" name="quantity" value={props.quantity} />}
      <button
        type="submit"
        disabled={props.disabled}
        aria-label={props.label}
        className={
          props.asLink
            ? "ml-2 rounded px-2 py-1 text-sm text-stone-600 underline hover:text-red-800"
            : "h-8 w-8 rounded border border-stone-300 hover:bg-amber-100 disabled:opacity-40"
        }
      >
        {props.children}
      </button>
    </form>
  );
}

/** The cart, or the carts after a split: lines, the pickup day and time, and what does not fit at that time. */
export async function CartSection({ state, input, products, locale, turnstile, prefill }: Props) {
  if (state.carts.length === 0) return null;
  const t = await getTranslations("Cart");
  const tCheckout = await getTranslations("Checkout");
  const checkoutLabels = {
    contact: tCheckout("contact"),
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
  };
  const today = pragueDate(input.now);
  const format = await getPickupFormatter(locale, today);

  const options = pickupOptions(input, format);

  // The card option: Stripe is set up and the total is from 15 Kč to the most that can be paid in advance.
  const { card, db } = getServices();
  const prepaidMax = card.available ? (await loadSettings(db)).prepaidTotalMinor : 0;

  return (
    <div id="kosik" className="mt-10 scroll-mt-24 space-y-4">
      {state.carts.map((cart, cartIndex) => {
        const plan = planCart(input, cart.lines, cart.pickup);
        const pickup = plan.pickup;
        const total = cart.lines.reduce(
          (sum, l) => sum + (products.get(l.productId)?.priceMinor ?? 0) * l.quantity,
          0,
        );
        const setBy = plan.setBy === null ? null : products.get(plan.setBy)?.name;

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

        return (
          <section key={cartIndex} aria-labelledby={`cart-${cartIndex}`} className="rounded-lg bg-white p-4 shadow-sm">
            <h2 id={`cart-${cartIndex}`} className="mb-3 text-xl font-semibold text-amber-900">
              {state.carts.length === 1 ? t("title") : t("reservation", { number: cartIndex + 1 })}
            </h2>

            <ul className="divide-y divide-stone-100">
              {plan.lines.map((line) => {
                const product = products.get(line.productId);
                if (!product) return null;
                const message = lineWarning(line, t, format.when);
                return (
                  <li key={line.productId} className="py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{product.name}</span>
                      <div className="flex items-center gap-1">
                        <LineButton
                          action={changeQuantity}
                          cart={cartIndex}
                          product={line.productId}
                          quantity={line.quantity - 1}
                          disabled={line.quantity <= 1}
                          label={t("decrease")}
                        >
                          −
                        </LineButton>
                        <span className="min-w-12 text-center">{t("pieces", { count: line.quantity })}</span>
                        <LineButton
                          action={changeQuantity}
                          cart={cartIndex}
                          product={line.productId}
                          quantity={line.quantity + 1}
                          disabled={line.quantity >= MAX_QUANTITY}
                          label={t("increase")}
                        >
                          +
                        </LineButton>
                        <LineButton action={removeLine} cart={cartIndex} product={line.productId} asLink>
                          {t("remove")}
                        </LineButton>
                      </div>
                      <span className="w-full text-right text-sm font-semibold sm:w-auto">
                        {formatPrice(product.priceMinor * line.quantity, locale)}
                      </span>
                    </div>
                    {message && <p className="mt-1 text-sm text-red-800">{message}</p>}
                  </li>
                );
              })}
            </ul>

            <p className="mt-3 flex justify-between border-t border-stone-200 pt-3 font-semibold">
              <span>{t("total")}</span>
              <span>{formatPrice(total, locale)}</span>
            </p>

            {pickup ? (
              <>
                <p className="mt-3">
                  <strong>{t("pickup", { when: format.when(pickup) })}</strong>
                </p>
                {setBy && <p className="text-sm text-stone-600">{t("setBy", { name: setBy })}</p>}
                <PickupForm
                  // A new key when the pickup moves, so the selects start from it again.
                  key={`${pickup.date} ${pickup.time}`}
                  cartIndex={cartIndex}
                  options={options}
                  date={pickup.date}
                  time={pickup.time}
                  labels={{ day: t("day"), time: t("time"), submit: t("changeTime") }}
                />
              </>
            ) : (
              <p className="mt-3 text-red-800">{t("nothingReady", { days: BOOKABLE_DAYS })}</p>
            )}

            {pickup && plan.lines.every((line) => line.ok) && (
              <CheckoutForm
                cartIndex={cartIndex}
                date={pickup.date}
                time={pickup.time}
                turnstile={turnstile}
                locale={locale}
                labels={checkoutLabels}
                defaultName={prefill?.name}
                defaultPhone={prefill?.phone ?? undefined}
                cardHint={cardHint}
              />
            )}

            {plan.split && (
              <form action={splitCart} className="mt-3">
                <input type="hidden" name="cart" value={cartIndex} />
                <button
                  type="submit"
                  className="rounded border border-amber-800 px-3 py-1.5 text-sm text-amber-900 hover:bg-amber-100"
                >
                  {t("split")}
                </button>
              </form>
            )}
          </section>
        );
      })}
    </div>
  );
}
