"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CardPaymentAnswer } from "@/app/api/payments/card/route";
import { leaveForPayment } from "./leave-for-payment";

/**
 * "Zaplatit předem kartou" of the confirmation page: asks the server for the Stripe page of this Reservation and goes
 * there. When there is nothing to pay any more the server answers with the confirmation page itself, which is then
 * reloaded to show what it is now.
 */
export function CardPayButton(props: {
  token: string;
  labels: { pay: string; paying: string; failed: string; rateLimited: string };
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function pay() {
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/payments/card", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: props.token }),
      });
      const answer: CardPaymentAnswer | null = await response.json().catch(() => null);
      if (answer && "url" in answer) {
        // A path of this site is the page itself; anything else is Stripe.
        if (answer.url.startsWith("/") || leaveForPayment(answer.url)) router.refresh();
        else return; // the page is leaving
      } else {
        setMessage(answer?.error === "rate_limited" ? props.labels.rateLimited : props.labels.failed);
      }
    } catch {
      setMessage(props.labels.failed);
    }
    setPending(false);
  }

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={pay}
        disabled={pending}
        className="rounded-xl bg-accent px-4 py-2 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
      >
        {pending ? props.labels.paying : props.labels.pay}
      </button>
      {message && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-800">
          {message}
        </p>
      )}
    </div>
  );
}
