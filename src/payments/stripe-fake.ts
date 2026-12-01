/**
 * The fake card client of tests and Playwright: Stripe in memory. It records every call, and the test decides what
 * happens to a session (`pay`, `expire`) and what fails (`failNext`). It refuses what Stripe refuses (an amount under
 * 15 Kč, a second refund of one payment: that one is answered with the id of the first refund, like the real client does), and it
 * verifies real webhook signatures with `FAKE_STRIPE_WEBHOOK_SECRET`, through the same code as the real client.
 * In the mode that Playwright uses (`autoPay`) a session is paid the moment it is created, and its page is the success URL.
 */

import { CARD_MIN_MINOR } from "./amounts";
import { type CardPayments, type NewCheckout, readCardEvent } from "./stripe";

/** The secret that `tests/support/stripe.ts` signs events with. */
export const FAKE_STRIPE_WEBHOOK_SECRET = "whsec_fake_secret_for_tests_only";

type Method = "createCheckout" | "getCheckout" | "refund";

export type FakeSession = {
  id: string;
  reservationId: number;
  amountMinor: number;
  url: string;
  successUrl: string;
  status: "open" | "complete" | "expired";
  paid: boolean;
  paymentIntentId: string | null;
};

export type FakeCard = CardPayments & {
  /** Every call in order, also the ones that failed. */
  calls: { method: Method; params: unknown }[];
  sessions: FakeSession[];
  /** The refunds that were made (a repeat refund of a payment that was refunded already is not one). */
  refunds: { id: string; paymentIntentId: string }[];
  /** The customer paid the session: it is complete and has a PaymentIntent. */
  pay(sessionId: string): FakeSession;
  /** The hour ran out. */
  expire(sessionId: string): FakeSession;
  /** The next call of the method rejects, once. */
  failNext(method: Method): void;
};

let counter = 0;
const uniqueId = (prefix: string) => `${prefix}_${(++counter).toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export function createFakeCard({ autoPay = false }: { autoPay?: boolean } = {}): FakeCard {
  const calls: FakeCard["calls"] = [];
  const sessions: FakeSession[] = [];
  const refunds: FakeCard["refunds"] = [];
  const failures = new Set<Method>();

  function record(method: Method, params: unknown): void {
    calls.push({ method, params });
    if (failures.delete(method)) throw new Error(`${method}: forced failure`);
  }

  function find(id: string): FakeSession {
    const session = sessions.find((s) => s.id === id);
    if (!session) throw new Error(`No such checkout session: ${id}`);
    return session;
  }

  const card: FakeCard = {
    available: true,
    calls,
    sessions,
    refunds,

    pay(sessionId) {
      const session = find(sessionId);
      session.status = "complete";
      session.paid = true;
      session.paymentIntentId = uniqueId("pi_test");
      return session;
    },

    expire(sessionId) {
      const session = find(sessionId);
      session.status = "expired";
      return session;
    },

    failNext(method) {
      failures.add(method);
    },

    async createCheckout(params: NewCheckout) {
      record("createCheckout", params);
      if (params.amountMinor < CARD_MIN_MINOR) throw new Error("Amount must be at least 15 Kč");
      const id = uniqueId("cs_test");
      const successUrl = params.successUrl.replace("{CHECKOUT_SESSION_ID}", id);
      const session: FakeSession = {
        id,
        reservationId: params.reservationId,
        amountMinor: params.amountMinor,
        url: autoPay ? successUrl : `https://checkout.stripe.test/c/pay/${id}`,
        successUrl,
        status: "open",
        paid: false,
        paymentIntentId: null,
      };
      sessions.push(session);
      if (autoPay) card.pay(id);
      return { id, url: session.url };
    },

    async getCheckout(id) {
      record("getCheckout", id);
      const session = find(id);
      return {
        id: session.id,
        status: session.status,
        url: session.status === "open" ? session.url : null,
        paid: session.paid,
        reservationId: session.reservationId,
        paymentIntentId: session.paymentIntentId,
        amountMinor: session.amountMinor,
      };
    },

    async refund(paymentIntentId) {
      record("refund", paymentIntentId);
      const made = refunds.find((r) => r.paymentIntentId === paymentIntentId);
      if (made) return made.id;
      if (!sessions.some((s) => s.paymentIntentId === paymentIntentId)) throw new Error(`No such payment_intent: ${paymentIntentId}`);
      const id = uniqueId("re_test");
      refunds.push({ id, paymentIntentId });
      return id;
    },

    readEvent: (body, signature) => readCardEvent(body, signature, FAKE_STRIPE_WEBHOOK_SECRET),
  };
  return card;
}

const globalForCard = globalThis as typeof globalThis & { __bakeryFakeCard?: FakeCard };

/**
 * The card client of fakes mode. The pages, route handlers and server actions of one Next server may live in separate
 * bundles with a container each, and a session made by one must be found by the other: so it is one object on globalThis.
 */
export function sharedFakeCard(): FakeCard {
  globalForCard.__bakeryFakeCard ??= createFakeCard({ autoPay: true });
  return globalForCard.__bakeryFakeCard;
}
