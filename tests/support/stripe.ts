import Stripe from "stripe";
import { now } from "../../src/lib/clock";
import { FAKE_STRIPE_WEBHOOK_SECRET } from "../../src/payments/stripe-fake";

/**
 * Stripe webhook events as the endpoint receives them: the raw body and a `Stripe-Signature` header signed with the
 * webhook secret the fake card client verifies with. `at` is the instant of the signature (default: the test clock).
 */

type Signed = { body: string; signature: string };

export function sign(event: object, { secret = FAKE_STRIPE_WEBHOOK_SECRET, at = now() }: { secret?: string; at?: Date } = {}): Signed {
  const body = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({ payload: body, secret, timestamp: Math.floor(at.getTime() / 1000) });
  return { body, signature };
}

export type SessionFields = {
  id: string;
  reservationId?: number | string | null;
  amountMinor: number;
  paymentIntentId?: string | null;
  paymentStatus?: "paid" | "unpaid";
  currency?: string;
};

/** A Checkout Session object as Stripe sends it inside an event. */
export function sessionObject(fields: SessionFields) {
  return {
    id: fields.id,
    object: "checkout.session",
    status: fields.paymentStatus === "unpaid" ? "open" : "complete",
    payment_status: fields.paymentStatus ?? "paid",
    currency: fields.currency ?? "czk",
    amount_total: fields.amountMinor,
    payment_intent: fields.paymentIntentId === undefined ? `pi_${fields.id}` : fields.paymentIntentId,
    metadata: fields.reservationId === null ? {} : { reservation_id: String(fields.reservationId) },
    url: null,
  };
}

export function eventOf(type: string, object: object, id = `evt_${Math.random().toString(36).slice(2)}`) {
  return { id, object: "event", type, data: { object } };
}

/** `checkout.session.completed` (or the other type given) for a paid session, signed. */
export function paidEvent(fields: SessionFields, { type = "checkout.session.completed", ...options }: { type?: string; secret?: string; at?: Date } = {}): Signed {
  return sign(eventOf(type, sessionObject(fields)), options);
}

export function refundFailedEvent(refundId: string): Signed {
  return sign(eventOf("refund.failed", { id: refundId, object: "refund", status: "failed" }));
}
