"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CheckoutAnswer } from "@/app/api/checkout/route";
import { chooseTime } from "@/cart/actions";
import { leaveForPayment } from "./leave-for-payment";
import type { Locale } from "@/i18n/locale";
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
};

/** Which message an error answer of POST /api/checkout gets. */
function messageFor(answer: Extract<CheckoutAnswer, { error: string }>, labels: CheckoutLabels): string {
  switch (answer.error) {
    case "rate_limited":
      return labels.rateLimited;
    case "turnstile":
      return labels.turnstile;
    case "telegram":
      return labels.telegram;
    case "call_us":
      return labels.callUs;
    case "unavailable":
      return answer.next ? labels.raced : labels.nowhere;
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
        (fields.includes("lines") || fields.includes("pickup")) && labels.invalidCart,
      ].filter(Boolean);
      return messages.join(" ") || labels.failed;
    }
  }
}

/**
 * The checkout form of one cart, inside its contact box on the Cart page (the box and its heading are the page's). It sends the cart's index and the pickup the page showed to
 * POST /api/checkout, then goes to the confirmation page. The server shows it only when every line
 * fits at that pickup, and checks everything again. When someone else took the last pieces in the
 * meantime, it moves the cart's pickup to the next possible time (the `chooseTime` action) and
 * stays on the page with what the Customer typed. In the Telegram Mini App the form also sends the init data (the server
 * checks it again) and gets the name and the phone of the account when they are known, unless the Customer typed already.
 */
export function CheckoutForm(props: {
  cartIndex: number;
  date: string;
  time: string;
  turnstile: TurnstileWidget;
  locale: Locale;
  labels: CheckoutLabels;
  /** The signed-in Customer's name and phone: what the fields start with (the Customer may change them). */
  defaultName?: string;
  defaultPhone?: string;
  /** What the Customer is told about paying by card; given only when the card option is offered. */
  cardHint?: string;
  /** The cart's total, formatted: the row "Celkem ..." above the buttons. */
  total: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [resetCount, setResetCount] = useState(0);
  const telegram = useTelegramCustomer();
  const nameInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);

  // The inputs stay uncontrolled: what arrives is put in only when the input is still empty.
  const telegramName = telegram?.name ?? null;
  const telegramPhone = telegram?.phone ?? null;
  useEffect(() => {
    if (telegramName && nameInput.current?.value === "") nameInput.current.value = telegramName;
    if (telegramPhone && phoneInput.current?.value === "") phoneInput.current.value = telegramPhone;
  }, [telegramName, telegramPhone]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
        return; // stay "pending" until the page changes
      }
      setMessage(answer ? messageFor(answer, props.labels) : props.labels.failed);
      if (answer?.error === "unavailable" && answer.next) {
        const move = new FormData();
        move.set("cart", String(props.cartIndex));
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
        <input type="hidden" name="cart" value={props.cartIndex} />
        <input type="hidden" name="date" value={props.date} />
        <input type="hidden" name="time" value={props.time} />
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
      <p className="mt-4 flex justify-between text-base font-semibold">
        <span>{labels.total}</span>
        <span>{props.total}</span>
      </p>
      <button
        type="submit"
        disabled={pending}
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
            disabled={pending}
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
