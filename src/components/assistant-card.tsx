"use client";

import { useTranslations } from "next-intl";
import type { ChatCard } from "@/assistant/present";
import { MAX_QUANTITY, MIN_QUANTITY } from "@/lib/cart";
import { ProductPhoto } from "./product-photo";

/** A Product of a cart, as the chat knows it: which cart has it and how many pieces. */
export type CartLineInfo = { cart: number; productId: number; quantity: number };

/**
 * What a card's buttons do, each as the `action` of a form: "add" gets the fields `product` and `quantity`, "set" also
 * `cart`, "remove" `cart` and `product`. The website passes the cart's server actions, phone entry functions that change
 * the draft in the browser.
 */
export type CardActions = {
  add: (form: FormData) => void | Promise<void>;
  set: (form: FormData) => void | Promise<void>;
  remove: (form: FormData) => void | Promise<void>;
};

const BUTTON =
  "min-h-10 min-w-10 rounded-full bg-accent px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-hover";

/** The number of pieces, prefilled with what the Customer asked for. */
function QuantityInput({ value }: { value: number }) {
  const t = useTranslations("Assistant");
  return (
    <input
      type="number"
      name="quantity"
      defaultValue={value}
      min={MIN_QUANTITY}
      max={MAX_QUANTITY}
      aria-label={t("quantity")}
      className="h-[46px] w-20 rounded-xl border border-line bg-card px-2"
    />
  );
}

/**
 * One card of the assistant: the Product and the phrase it answers, with the form that is the only way the
 * chat changes the cart (or, on the Staff screen, the Reservation being typed in). "+" adds the quantity, "set" changes the line that is in the cart and "remove"
 * takes it out. The last two have no button when the line is gone (the Customer removed it meanwhile).
 * Compact on purpose: the photo is a narrow column on the left, so a card is not taller than a phone's screen.
 */
export function AssistantCard({ card, line, actions }: { card: ChatCard; line: CartLineInfo | undefined; actions: CardActions }) {
  const t = useTranslations("Assistant");

  return (
    <li className="flex min-w-0 overflow-hidden rounded-[14px] border border-line bg-card">
      {card.photo && (
        <div className="w-28 shrink-0 self-start">
          <ProductPhoto src={card.photo} alt={card.name} />
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 break-words font-serif font-semibold">{card.name}</h3>
          <p className="whitespace-nowrap font-semibold">{card.price}</p>
        </div>
        <p className="break-words text-sm text-muted">{card.description}</p>
        <p className="break-words text-sm font-medium text-soft-ink">{t("answers", { phrase: card.phrase })}</p>
        {line && <p className="text-sm text-ink">{t("inCart", { count: line.quantity })}</p>}
        {card.action === "add" && (
          <form action={actions.add} className="flex items-center gap-2">
            <input type="hidden" name="product" value={card.productId} />
            <QuantityInput value={card.quantity} />
            <button type="submit" aria-label={t("add", { name: card.name })} className={BUTTON}>
              +
            </button>
          </form>
        )}
        {card.action === "set" && line && (
          <form action={actions.set} className="flex items-center gap-2">
            <input type="hidden" name="cart" value={line.cart} />
            <input type="hidden" name="product" value={card.productId} />
            <QuantityInput value={card.quantity} />
            <button type="submit" className={BUTTON}>
              {t("set")}
            </button>
          </form>
        )}
        {card.action === "remove" && line && (
          <form action={actions.remove}>
            <input type="hidden" name="cart" value={line.cart} />
            <input type="hidden" name="product" value={card.productId} />
            <button type="submit" className="min-h-10 rounded-full border border-red-800 px-4 text-sm font-medium text-red-900 transition-colors duration-150 hover:bg-red-50">
              {t("remove")}
            </button>
          </form>
        )}
      </div>
    </li>
  );
}
