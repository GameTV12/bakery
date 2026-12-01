/**
 * Card payments through hosted Stripe Checkout (CZK, test mode): the part of Stripe the bakery uses. The real client
 * posts to api.stripe.com with the SDK's fetch client (so a test injects `fetch`); the fake one (`stripe-fake.ts`)
 * serves tests and Playwright. Both read webhooks with `readCardEvent`, so what a real event means is written once.
 * The SDK is loaded when it is first needed, so the pages that only import the services stay light.
 */

import { createTranslator } from "next-intl";
import type Stripe from "stripe";
import type { Locale } from "@/i18n/locale";
import { messagesFor } from "@/i18n/messages";
import { now } from "@/lib/clock";

const TIMEOUT_MS = 10_000;

/** A Checkout Session, as far as the bakery cares. */
export type CardCheckout = {
  id: string;
  status: "open" | "complete" | "expired";
  /** The page the Customer pays on; null once the session is complete or expired. */
  url: string | null;
  /** Money has been received, in CZK. */
  paid: boolean;
  /** The Reservation the session was made for (its metadata); null when it names none. */
  reservationId: number | null;
  paymentIntentId: string | null;
  amountMinor: number;
};

export type CardEvent =
  | { kind: "paid"; checkout: CardCheckout & { reservationId: number } }
  | { kind: "refund_failed"; refundId: string }
  | { kind: "ignored" };

export type NewCheckout = {
  reservationId: number;
  pickupCode: string;
  amountMinor: number;
  locale: Locale;
  /** May contain `{CHECKOUT_SESSION_ID}`, which Stripe fills in. */
  successUrl: string;
  cancelUrl: string;
  expiresAt: Date;
};

export type CardPayments = {
  /** Both keys are set. Without them no card option is shown anywhere. */
  available: boolean;
  createCheckout(params: NewCheckout): Promise<{ id: string; url: string }>;
  getCheckout(id: string): Promise<CardCheckout>;
  /**
   * Refunds the whole payment and gives the refund's id. When it was refunded already (an earlier call that timed out
   * may have made the refund) it gives the id of the newest refund; null only when there is none to be found.
   */
  refund(paymentIntentId: string): Promise<string | null>;
  /** The event of a webhook call, or null when its signature is missing, wrong or too old. */
  readEvent(body: string, signature: string | null): Promise<CardEvent | null>;
};

async function sdk(): Promise<typeof Stripe> {
  return (await import("stripe")).default;
}

/** Stripe has no Ukrainian: its page picks the language of the browser. */
const STRIPE_LOCALE: Record<Locale, string> = { cs: "cs", en: "en", ru: "ru", vi: "vi", uk: "auto" };

/** The name of the one line on Stripe's page, in the Customer's language: "Bakery8 – rezervace R-1234". */
function cardLine(locale: Locale, code: string): string {
  return createTranslator({ locale, messages: messagesFor(locale), namespace: "Reservation" })("cardLine", { code });
}

const RESERVATION_ID = /^\d{1,9}$/;

/** A Checkout Session object (from the API or from an event) as a `CardCheckout`. */
export function parseCheckout(session: Stripe.Checkout.Session): CardCheckout {
  const reservationId = session.metadata?.reservation_id;
  const intent = session.payment_intent;
  return {
    id: session.id,
    status: session.status === "complete" ? "complete" : session.status === "expired" ? "expired" : "open",
    url: session.url ?? null,
    paid: session.payment_status === "paid" && session.currency === "czk",
    reservationId: typeof reservationId === "string" && RESERVATION_ID.test(reservationId) ? Number(reservationId) : null,
    paymentIntentId: typeof intent === "string" ? intent : (intent?.id ?? null),
    amountMinor: typeof session.amount_total === "number" ? session.amount_total : 0,
  };
}

/** What a verified event means for the bakery. */
function parseEvent(event: { type: string; data: { object: unknown } }): CardEvent {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const checkout = parseCheckout(event.data.object as Stripe.Checkout.Session);
      return checkout.paid && checkout.reservationId !== null
        ? { kind: "paid", checkout: { ...checkout, reservationId: checkout.reservationId } }
        : { kind: "ignored" };
    }
    case "refund.failed": {
      const id = (event.data.object as { id?: unknown }).id;
      return typeof id === "string" ? { kind: "refund_failed", refundId: id } : { kind: "ignored" };
    }
    default:
      return { kind: "ignored" };
  }
}

/**
 * Checks the signature of a webhook call (five minutes of age at most, counted from the app's clock) and reads the
 * event. Null when the signature is missing or wrong, the body was changed, or there is no secret.
 */
export async function readCardEvent(body: string, signature: string | null, secret: string | undefined): Promise<CardEvent | null> {
  if (!secret || !signature) return null;
  const Sdk = await sdk();
  try {
    return parseEvent(Sdk.webhooks.constructEvent(body, signature, secret, undefined, undefined, now().getTime()));
  } catch {
    return null;
  }
}

export function createRealCard(
  { secretKey, webhookSecret }: { secretKey: string | undefined; webhookSecret: string | undefined },
  fetchFn: typeof fetch = (...args) => fetch(...args),
): CardPayments {
  let client: Promise<Stripe> | undefined;
  const stripe = (): Promise<Stripe> => {
    if (!secretKey) return Promise.reject(new Error("Stripe is not configured"));
    client ??= sdk().then(
      (Sdk) => new Sdk(secretKey, { httpClient: Sdk.createFetchHttpClient(fetchFn), timeout: TIMEOUT_MS, maxNetworkRetries: 0, telemetry: false }),
    );
    return client;
  };

  return {
    available: Boolean(secretKey && webhookSecret),

    async createCheckout(params) {
      const session = await (await stripe()).checkout.sessions.create({
        mode: "payment",
        // Cards include Apple Pay and Google Pay. (This SDK has no `payment_method_types`: the filter is its way to say it.)
        allowed_payment_method_types: ["card"],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "czk",
              unit_amount: params.amountMinor,
              product_data: { name: cardLine(params.locale, params.pickupCode) },
            },
          },
        ],
        adaptive_pricing: { enabled: false },
        metadata: { reservation_id: String(params.reservationId) },
        expires_at: Math.floor(params.expiresAt.getTime() / 1000),
        locale: STRIPE_LOCALE[params.locale] as Stripe.Checkout.SessionCreateParams.Locale,
        success_url: params.successUrl,
        cancel_url: params.cancelUrl,
      });
      if (!session.url) throw new Error("Stripe gave no payment page");
      return { id: session.id, url: session.url };
    },

    async getCheckout(id) {
      return parseCheckout(await (await stripe()).checkout.sessions.retrieve(id));
    },

    async refund(paymentIntentId) {
      try {
        return (await (await stripe()).refunds.create({ payment_intent: paymentIntentId })).id;
      } catch (error) {
        if ((error as { code?: unknown }).code !== "charge_already_refunded") throw error;
        // Stripe made the refund and the answer was lost (a timeout): its id is still needed to match a later refund.failed.
        const { data } = await (await stripe()).refunds.list({ payment_intent: paymentIntentId, limit: 1 });
        return data[0]?.id ?? null;
      }
    },

    readEvent: (body, signature) => readCardEvent(body, signature, webhookSecret),
  };
}
