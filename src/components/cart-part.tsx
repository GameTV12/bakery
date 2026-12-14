import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { changeQuantity, removeLine, splitCart } from "@/cart/actions";
import type { MenuProduct } from "@/db/menu";
import { PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH } from "@/db/photos";
import type { Locale } from "@/i18n/locale";
import type { pickupFormatter } from "@/i18n/pickup";
import { lineWarning, type PickupOptions } from "@/i18n/pickup-options";
import { formatPrice } from "@/i18n/price";
import { BOOKABLE_DAYS, type CartPlan } from "@/lib/availability";
import { MAX_QUANTITY } from "@/lib/cart";
import { PickupForm } from "./pickup-form";

/** The box of the Cart page (DESIGN.md: a white card, a 1px line, a 14px radius, 20px of padding). */
export const BOX = "rounded-[14px] border border-line bg-card p-5";
/** The heading of a box: Lora, 20px, semibold. */
export const BOX_HEADING = "mb-3 font-serif text-xl font-semibold";

const STEPPER_BUTTON =
  "size-[34px] rounded-full text-lg leading-none text-accent transition-colors duration-150 hover:bg-soft disabled:opacity-40 disabled:hover:bg-transparent";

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
  label: string;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <form action={props.action}>
      <input type="hidden" name="cart" value={props.cart} />
      <input type="hidden" name="product" value={props.product} />
      {props.quantity !== undefined && <input type="hidden" name="quantity" value={props.quantity} />}
      <button type="submit" disabled={props.disabled} aria-label={props.label} className={props.className}>
        {props.children}
      </button>
    </form>
  );
}

type Props = {
  cartIndex: number;
  /** How many parts the Cart has: the heading is numbered when there are two or more. */
  partCount: number;
  plan: CartPlan;
  /** The part's total, in minor units. */
  total: number;
  products: Map<number, MenuProduct>;
  options: PickupOptions;
  format: ReturnType<typeof pickupFormatter>;
  locale: Locale;
};

/**
 * One part of the Cart, a box on the Cart page: its lines (thumb, name, stepper, line total, remove), what does not fit at the
 * pickup, the part's total, the pickup day and time, and the way to change them or to split the part. Each part becomes
 * one Reservation (its contact box is the page's).
 */
export async function CartPart({ cartIndex, partCount, plan, total, products, options, format, locale }: Props) {
  const t = await getTranslations("Cart");
  const { pickup } = plan;
  const setBy = plan.setBy === null ? null : products.get(plan.setBy)?.name;
  // "Rezervace 2 · zítra", or "Rezervace · zítra" when it is the only part. The separator is not part of the messages.
  const title = partCount > 1 ? t("reservation", { number: cartIndex + 1 }) : t("single");
  const heading = pickup ? `${title} · ${format.day(pickup.date)}` : title;

  return (
    <section aria-labelledby={`cart-${cartIndex}`} className={BOX}>
      <h2 id={`cart-${cartIndex}`} className={BOX_HEADING}>
        {heading}
      </h2>

      <ul className="divide-y divide-line">
        {plan.lines.map((line) => {
          const product = products.get(line.productId);
          if (!product) return null;
          const message = lineWarning(line, t, format.when);
          return (
            <li key={line.productId} className="py-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                {product.photo ? (
                  <Image
                    src={product.photo}
                    alt=""
                    width={PRODUCT_PHOTO_WIDTH}
                    height={PRODUCT_PHOTO_HEIGHT}
                    unoptimized
                    className="h-[33px] w-11 shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <div aria-hidden="true" className="h-[33px] w-11 shrink-0 rounded-md bg-soft" />
                )}
                <span className="min-w-0 flex-1 basis-32 font-medium">{product.name}</span>
                <div
                  role="group"
                  aria-label={`${product.name}, ${t("pieces", { count: line.quantity })}`}
                  className="flex items-center rounded-full border border-accent"
                >
                  <LineButton
                    action={changeQuantity}
                    cart={cartIndex}
                    product={line.productId}
                    quantity={line.quantity - 1}
                    disabled={line.quantity <= 1}
                    label={t("decrease")}
                    className={STEPPER_BUTTON}
                  >
                    −
                  </LineButton>
                  <span aria-hidden="true" className="min-w-7 text-center text-[15px] font-semibold">
                    {line.quantity}
                  </span>
                  <LineButton
                    action={changeQuantity}
                    cart={cartIndex}
                    product={line.productId}
                    quantity={line.quantity + 1}
                    disabled={line.quantity >= MAX_QUANTITY}
                    label={t("increase")}
                    className={STEPPER_BUTTON}
                  >
                    +
                  </LineButton>
                </div>
                <span className="ml-auto w-16 text-right font-semibold">{formatPrice(product.priceMinor * line.quantity, locale)}</span>
                <LineButton
                  action={removeLine}
                  cart={cartIndex}
                  product={line.productId}
                  label={t("remove")}
                  className="size-[34px] rounded-full text-xl leading-none text-muted transition-colors duration-150 hover:bg-soft hover:text-accent"
                >
                  ×
                </LineButton>
              </div>
              {message && <p className="mt-1 text-sm text-red-800">{message}</p>}
            </li>
          );
        })}
      </ul>

      <p className="flex justify-between border-t border-line pt-3 font-semibold">
        <span>{t("total")}</span>
        <span>{formatPrice(total, locale)}</span>
      </p>

      {pickup ? (
        <>
          <p className="mt-3">
            <strong>{t("pickup", { when: format.when(pickup) })}</strong>
          </p>
          {setBy && <p className="text-sm text-muted">{t("setBy", { name: setBy })}</p>}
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

      {plan.split && (
        <form action={splitCart} className="mt-3">
          <input type="hidden" name="cart" value={cartIndex} />
          <button
            type="submit"
            className="min-h-[46px] rounded-xl border border-accent px-4 text-[15px] font-medium text-accent transition-colors duration-150 hover:bg-soft"
          >
            {t("split")}
          </button>
        </form>
      )}
    </section>
  );
}
