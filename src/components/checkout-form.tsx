"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import type { CheckoutAnswer } from "@/app/api/checkout/route";
import { chooseTime } from "@/cart/actions";
import { leaveForPayment } from "./leave-for-payment";
import type { Locale } from "@/i18n/locale";
import type { Pickup } from "@/lib/availability";
import type { TurnstileWidget } from "@/lib/turnstile";
import { NAME_MAX, NOTE_MAX } from "@/reservations/fields";
import { useTelegramCustomer } from "./telegram-mini-app";
import { TurnstileField } from "./turnstile-field";

export type CheckoutLabels = {
  name: string;
  phone: string;
  phoneHint: string;
  note: string;
  submit: string;
  submitting: string;
  /** Messages for the answers of the checkout route. */
  invalidName: string;
  invalidPhone: string;
  invalidNote: string;
  invalidCart: string;
  turnstile: string;
  /** The init data of the Telegram Mini App is no longer valid. */
  telegram: string;
  rateLimited: string;
  callUs: string;
  /** The last pieces went to someone else and the pickup was moved to the next possible time. */
  raced: string;
  /** Nothing is available in the next 14 days. */
  nowhere: string;
  failed: string;
  /** The second button, shown when `cardHint` is given. */
  payByCard: string;
  /** The word of the row above the buttons: "Celkem". */
  total: string;
  /** Shown above the buttons while some part cannot be reserved: why they are disabled. */
  blocked: string;
};

/** One part of the Cart as the form shows it. */
export type CheckoutPart = {
  /** The part's index in the Cart cookie: what the route calls `cart`. */
  cartIndex: number;
  /** The pickup the page shows for the part; null when none is possible (then the form is `blocked`). */
  pickup: Pickup | null;
  /** "Rezervace 2": the part's name when the Cart has two or more parts, null for one part. */
  title: string | null;
  /** The part's total, formatted. */
  total: string;
};

/**
 * Which message an error answer of POST /api/checkout gets. `named` puts the part's name in front of a message about one
 * part ("Rezervace 2: ..."), when the Cart has more than one; the messages about the name, the phone and the note are
 * about the form, so they get none.
 */
function messageFor(
  answer: Extract<CheckoutAnswer, { error: string }>,
  labels: CheckoutLabels,
  named: (cart: number, text: string) => string,
): string {
  switch (answer.error) {
    case "rate_limited":
      return labels.rateLimited;
    case "turnstile":
      return labels.turnstile;
    case "telegram":
      return labels.telegram;
    case "call_us":
      return named(answer.cart, labels.callUs);
    case "unavailable":
      return named(answer.cart, answer.next ? labels.raced : labels.nowhere);
    case "no_cart":
      return labels.invalidCart;
    case "bad_request":
      return labels.failed;
    case "invalid": {
      const { fields } = answer;
      const messages = [
        fields.includes("name") && labels.invalidName,
        fields.includes("phone") && labels.invalidPhone,
        fields.includes("note") && labels.invalidNote,
        (fields.includes("lines") || fields.includes("pickup")) && named(answer.cart, labels.invalidCart),
      ].filter(Boolean);
      return messages.join(" ") || labels.failed;
    }
  }
}

/**
 * The checkout form of the whole Cart, inside the one contact box of the Cart page (the box and its heading are the page's).
 * It sends the index and the pickup the page showed for every part to POST /api/checkout, which makes a Reservation for each
 * (all or none), then goes to the first one's confirmation page. With two or more parts it lists each part's total above
 * "Celkem". While some part cannot be reserved (`blocked`) the buttons are disabled and a line says why. The server checks
 * everything again. When someone else took the last pieces of a part in the meantime, it moves that part's pickup to the next
 * possible time (the `chooseTime` action) and stays on the page with what the Customer typed; a message about one part starts
 * with its title. In the Telegram Mini App the form also sends the init data (the server
 * checks it again) and gets the name and the phone of the account when they are known, unless the Customer typed already.
 */
export function CheckoutForm(props: {
  parts: CheckoutPart[];
  /** Some part cannot be reserved (no pickup, or a line that does not fit): nothing can be sent. */
  blocked: boolean;
  turnstile: TurnstileWidget;
  locale: Locale;
  labels: CheckoutLabels;
  /** The signed-in Customer's name and phone: what the fields start with (the Customer may change them). */
  defaultName?: string;
  defaultPhone?: string;
  /** What the Customer is told about paying by card; given only when the card option is offered (one part). */
  cardHint?: string;
  /** The Cart's total, formatted: the row "Celkem ..." above the buttons. */
  total: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [resetCount, setResetCount] = useState(0);
  const telegram = useTelegramCustomer();
  const blockedId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);

  // The inputs stay uncontrolled: what arrives is put in only when the input is still empty.
  const telegramName = telegram?.name ?? null;
  const telegramPhone = telegram?.phone ?? null;
  useEffect(() => {
    if (telegramName && nameInput.current?.value === "") nameInput.current.value = telegramName;
    if (telegramPhone && phoneInput.current?.value === "") phoneInput.current.value = telegramPhone;
  }, [telegramName, telegramPhone]);

  const named = (cart: number, text: string) => {
    const title = props.parts.find((part) => part.cartIndex === cart)?.title;
    return title ? `${title}: ${text}` : text;
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (props.blocked) return;
    // The button that was pressed adds its own `pay=card`.
    const body = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/checkout", { method: "POST", body });
      const answer: CheckoutAnswer | null = await response.json().catch(() => null);
      if (answer && "url" in answer) {
        // Inside Telegram the payment opens in the browser and the app shows the confirmation page.
        if (answer.payUrl && !leaveForPayment(answer.payUrl)) return;
        router.push(answer.url);
        // The route set the Cart cookie on its JSON response, which the router does not know about, and the layout (the
        // header's Cart item, the floating button) is kept across the navigation. The refresh renders it again, and
        // queues behind the push. A full page load would flash the default theme inside the Telegram Mini App.
        router.refresh();
        return; // stay "pending" until the page changes
      }
      setMessage(answer ? messageFor(answer, props.labels, named) : props.labels.failed);
      if (answer?.error === "unavailable" && answer.next) {
        const move = new FormData();
        move.set("cart", String(answer.cart));
        move.set("date", answer.next.date);
        move.set("time", answer.next.time);
        await chooseTime(move);
      }
    } catch {
      setMessage(props.labels.failed);
    }
    setResetCount((n) => n + 1); // a Turnstile token works once
    setPending(false);
  }

  const { labels } = props;
  const field = "mt-1 min-h-[46px] rounded-xl border border-line bg-card px-3 py-2 text-[15px] text-ink";
  const label = "flex flex-col text-[13px] text-muted";
  return (
    // A form that is submitted before the page has loaded would be sent by the browser as a GET, and the Customer's name
    // and phone would land in the address and in the server log. As a POST they are in the body, and the page just renders.
    <form method="post" onSubmit={submit}>
      <div className="space-y-3">
        {props.parts.map(
          ({ cartIndex, pickup }) =>
            pickup && (
              <Fragment key={cartIndex}>
                <input type="hidden" name="cart" value={cartIndex} />
                <input type="hidden" name="date" value={pickup.date} />
                <input type="hidden" name="time" value={pickup.time} />
              </Fragment>
            ),
        )}
        {telegram && <input type="hidden" name="initData" value={telegram.initData} />}
        <label className={label}>
          {labels.name}
          <input ref={nameInput} type="text" name="name" defaultValue={props.defaultName} required maxLength={NAME_MAX} autoComplete="name" className={field} />
        </label>
        <label className={label}>
          {labels.phone}
          <input ref={phoneInput} type="tel" name="phone" defaultValue={props.defaultPhone} required autoComplete="tel" className={field} />
          <span className="mt-1 text-xs">{labels.phoneHint}</span>
        </label>
        <label className={label}>
          {labels.note}
          <textarea name="note" rows={2} maxLength={NOTE_MAX} className={field} />
        </label>
        <TurnstileField config={props.turnstile} locale={props.locale} resetCount={resetCount} />
      </div>
      {message && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-800">
          {message}
        </p>
      )}
      {props.parts.length > 1 && (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {props.parts.map((part) => (
            <li key={part.cartIndex} className="flex justify-between py-2 text-[15px]">
              <span>{part.title}</span>
              <span>{part.total}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 flex justify-between text-base font-semibold">
        <span>{labels.total}</span>
        <span>{props.total}</span>
      </p>
      {props.blocked && (
        <p id={blockedId} className="mt-3 text-sm text-red-800">
          {labels.blocked}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || props.blocked}
        aria-describedby={props.blocked ? blockedId : undefined}
        className="mt-3 w-full rounded-xl bg-accent px-4 py-3 text-base font-semibold text-white transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
      >
        {pending ? labels.submitting : labels.submit}
      </button>
      {props.cardHint && (
        <div className="mt-3">
          <button
            type="submit"
            name="pay"
            value="card"
            disabled={pending || props.blocked}
            aria-describedby={props.blocked ? blockedId : undefined}
            className="w-full rounded-xl border border-accent px-4 py-3 text-base font-semibold text-accent transition-colors duration-150 hover:bg-soft disabled:opacity-60"
          >
            {pending ? labels.submitting : labels.payByCard}
          </button>
          <p className="mt-1 text-[13px] text-muted">{props.cardHint}</p>
        </div>
      )}
    </form>
  );
}
