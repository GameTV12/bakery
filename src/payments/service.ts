/**
 * Payments in advance (ticket 18, 19): starting a card payment, recording one, giving it back; the rules that a bank
 * transfer follows too (`bank-feed.ts`). Every change of one
 * Reservation's payments takes the lock of its row (`SELECT ... FOR UPDATE`), so two clicks, two deliveries of one webhook
 * and a cancellation at the same moment take turns. Stripe is never called inside a transaction that cancels something,
 * and a payment is refunded at most once: the row is locked, read again, and only then is the refund asked for.
 * It must not import `reservations/service.ts` (which imports this file) except for its types.
 */

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { loadClosesAt, loadRunOverrides } from "@/db/availability";
import type { Database, Queryable, Tx } from "@/db/client";
import { payments, reservationItems, reservations, standardSchedule } from "@/db/schema";
import type { Locale } from "@/i18n/locale";
import { authBaseUrl } from "@/lib/auth-url";
import { cutoffAt, runsOn } from "@/lib/availability";
import { now } from "@/lib/clock";
import { publicUrl } from "@/lib/public-url";
import { isAccessToken } from "@/reservations/access-token";
import { totalMinor } from "@/reservations/limits";
import type { StatusChange } from "@/reservations/service";
import { isNoShow, isOpen } from "@/reservations/status";
import { CARD_MIN_MINOR } from "./amounts";
import type { CardPayments } from "./stripe";

/** A Checkout Session lives for this long: Stripe takes 30 minutes to 24 hours. */
const SESSION_MS = 3_600_000;
const SESSION_ID = /^cs_[A-Za-z0-9_]{1,200}$/;

export type PaymentMethod = (typeof payments.method.enumValues)[number];

export type NewPayment = {
  method: "card";
  /** The Checkout Session id. */
  externalId: string;
  reservationId: number;
  amountMinor: number;
  paymentIntentId: string | null;
};

const log = (what: string, error?: unknown) =>
  // The name of an error, never its message: that may have a SQL statement with values in it.
  console.error(`payments: ${what}${error instanceof Error ? ` (${error.name})` : ""}`);

/** `payment_state` follows from the payments: any not refunded is "paid", otherwise any is "refunded", otherwise "unpaid". */
export async function syncPaymentState(tx: Tx, reservationId: number): Promise<void> {
  const rows = await tx.select({ refundedAt: payments.refundedAt }).from(payments).where(eq(payments.reservationId, reservationId));
  const state = rows.some((row) => row.refundedAt === null) ? "paid" : rows.length > 0 ? "refunded" : "unpaid";
  await tx.update(reservations).set({ paymentState: state }).where(eq(reservations.id, reservationId));
}

export async function reservationTotal(db: Queryable, reservationId: number): Promise<number> {
  const items = await db
    .select({ quantity: reservationItems.quantity, unitPriceMinor: reservationItems.unitPriceMinor })
    .from(reservationItems)
    .where(eq(reservationItems.reservationId, reservationId));
  return totalMinor(items);
}

/**
 * Whether the Reservation takes a payment of this amount as its payment: it is open (and not a No-show), unpaid, and the
 * amount is its total. The one rule of a card payment and of a bank transfer; any other payment is refunded (card) or
 * stays unmatched (transfer). Call it with the Reservation's row locked.
 */
export async function takesPayment(
  tx: Tx,
  reservation: typeof reservations.$inferSelect,
  amountMinor: number,
  at: Date,
): Promise<boolean> {
  return (
    isOpen(reservation.status) &&
    !isNoShow(reservation, await loadClosesAt(tx), at) &&
    reservation.paymentState === "unpaid" &&
    amountMinor === (await reservationTotal(tx, reservation.id))
  );
}

export type StartResult = { kind: "redirect"; url: string } | { kind: "paid" } | { kind: "not_payable" };

/**
 * Sends the Customer to Stripe. Payable: Stripe is set up, the Reservation is open (pending or confirmed, and not a
 * No-show), unpaid, and its total is at least 15 Kč. The row is locked for the whole call, so two clicks take turns:
 * the second finds the first one's session. A stored session that is still open gives its page again; one that was
 * paid is recorded (the success page and the webhook have not got there yet) and answers "paid"; any other gets a new session.
 */
export async function startCardPayment(
  db: Database,
  card: CardPayments,
  accessToken: string,
  locale: Locale,
): Promise<StartResult> {
  if (!card.available || !isAccessToken(accessToken)) return { kind: "not_payable" };
  const token = accessToken.toLowerCase();
  const base = authBaseUrl();
  const urlOf = (path: string) => publicUrl(base, path)!;

  const outcome = await db.transaction(async (tx): Promise<StartResult | { kind: "record"; payment: NewPayment }> => {
    const [row] = await tx.select().from(reservations).where(eq(reservations.accessToken, token)).for("update");
    if (!row || !isOpen(row.status) || row.paymentState !== "unpaid") return { kind: "not_payable" };
    const at = now();
    if (isNoShow(row, await loadClosesAt(tx), at)) return { kind: "not_payable" };
    const amountMinor = await reservationTotal(tx, row.id);
    if (amountMinor < CARD_MIN_MINOR) return { kind: "not_payable" };

    if (row.checkoutSessionId) {
      const known = await card.getCheckout(row.checkoutSessionId);
      if (known.status === "open" && known.url) return { kind: "redirect", url: known.url };
      if (known.paid) {
        return {
          kind: "record",
          payment: { method: "card", externalId: known.id, reservationId: row.id, amountMinor: known.amountMinor, paymentIntentId: known.paymentIntentId },
        };
      }
    }

    const created = await card.createCheckout({
      reservationId: row.id,
      pickupCode: row.pickupCode,
      amountMinor,
      locale,
      successUrl: `${urlOf(`/rezervace/${token}/zaplaceno`)}?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: urlOf(`/rezervace/${token}`),
      expiresAt: new Date(at.getTime() + SESSION_MS),
    });
    await tx.update(reservations).set({ checkoutSessionId: created.id }).where(eq(reservations.id, row.id));
    return { kind: "redirect", url: created.url };
  });

  if (outcome.kind !== "record") return outcome;
  await recordPayment(db, card, outcome.payment);
  return { kind: "paid" };
}

/**
 * Takes a payment that Stripe says was made. Idempotent on (method, external id): a delivery that comes again records
 * nothing, and only tries the refund again when an earlier try failed. The Reservation takes the money when it is open
 * (and not a No-show), unpaid and the amount is its total: it is paid and a pending one is confirmed (a Customer with
 * No-shows too). Any other payment (the Reservation was cancelled, picked up, is a No-show, was paid by another payment, or
 * the amount is wrong) leaves the Reservation's status alone and is refunded, right after the transaction. When that
 * refund fails this throws, so the webhook answers 500 and Stripe delivers it again. A payment for a Reservation that does
 * not exist (a reseed deleted it, and its payments with it) is refunded straight from its PaymentIntent, also after
 * the transaction and also throwing when that fails; `refund` treats "already refunded" as done, so a repeat is safe.
 */
export async function recordPayment(db: Database, card: CardPayments, payment: NewPayment): Promise<void> {
  const at = now();
  const toRefund = await db.transaction(async (tx): Promise<number | "orphan" | null> => {
    const [reservation] = await tx.select().from(reservations).where(eq(reservations.id, payment.reservationId)).for("update");
    if (!reservation) {
      log("a payment for a Reservation that does not exist");
      return "orphan";
    }

    const [inserted] = await tx
      .insert(payments)
      .values({ ...payment, paidAt: at })
      .onConflictDoNothing({ target: [payments.method, payments.externalId] })
      .returning({ id: payments.id });
    if (!inserted) {
      const [known] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.method, payment.method), eq(payments.externalId, payment.externalId)));
      return known && known.refundDue && known.refundedAt === null ? known.id : null;
    }

    const takes = await takesPayment(tx, reservation, payment.amountMinor, at);
    if (takes) {
      await tx.update(reservations).set({ status: "confirmed" }).where(eq(reservations.id, reservation.id));
    } else {
      await tx.update(payments).set({ refundDue: true }).where(eq(payments.id, inserted.id));
    }
    await syncPaymentState(tx, reservation.id);
    return takes ? null : inserted.id;
  });

  if (toRefund === "orphan") {
    // Nothing is stored for it: the Customer's money goes back from Stripe's own record.
    if (payment.paymentIntentId) await card.refund(payment.paymentIntentId);
  } else if (toRefund !== null) {
    await refundPayment(db, card, toRefund);
  }
}

/**
 * Gives one payment back, once: the Reservation's row is locked, the payment is read again (a refund that another
 * click or delivery made while this waited is not made twice), and Stripe is asked inside the transaction. Returns
 * whether it refunded now. A failure of Stripe throws and changes nothing. A bank transfer is not sent back from here: Staff
 * have sent it back from the bank, and this only records it (no call, no refund id).
 */
export async function refundPayment(db: Database, card: CardPayments, paymentId: number): Promise<boolean> {
  const [found] = await db.select({ reservationId: payments.reservationId }).from(payments).where(eq(payments.id, paymentId));
  if (!found) return false;
  return db.transaction(async (tx) => {
    await tx.select({ id: reservations.id }).from(reservations).where(eq(reservations.id, found.reservationId)).for("update");
    const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (!payment || payment.refundedAt !== null) return false;
    let refundId: string | null = null;
    if (payment.method === "card") {
      if (!payment.paymentIntentId) throw new Error("The payment has no PaymentIntent to refund");
      refundId = await card.refund(payment.paymentIntentId);
    }
    await tx.update(payments).set({ refundId, refundedAt: now() }).where(eq(payments.id, paymentId));
    await syncPaymentState(tx, found.reservationId);
    return true;
  });
}

/**
 * Staff give the money back by hand, once the Reservation is not open any more (cancelled, picked up, or a No-show) and
 * its payment is "paid": every payment that was not refunded is (a transfer is only recorded as sent back, see
 * `refundPayment`). A failure of Stripe is logged and the answer is "unchanged", so the button stays.
 */
export async function refundReservation(db: Database, card: CardPayments, id: number): Promise<StatusChange> {
  const [row] = await db
    .select({ status: reservations.status, pickupDate: reservations.pickupDate, paymentState: reservations.paymentState })
    .from(reservations)
    .where(eq(reservations.id, id));
  if (!row) return { kind: "not_found" };
  const unchanged: StatusChange = { kind: "unchanged", pickupDate: row.pickupDate };
  const open = isOpen(row.status) && !isNoShow(row, await loadClosesAt(db), now());
  if (open || row.paymentState !== "paid") return unchanged;

  let changed = false;
  const due = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.reservationId, id), isNull(payments.refundedAt)))
    .orderBy(asc(payments.id));
  for (const { id: paymentId } of due) {
    try {
      changed = (await refundPayment(db, card, paymentId)) || changed;
    } catch (error) {
      log("a refund by hand failed", error);
      break;
    }
  }
  return changed ? { kind: "changed", pickupDate: row.pickupDate } : unchanged;
}

/** Stripe says a refund failed: that payment is "paid" again, so Staff can refund it by hand. Idempotent. */
export async function markRefundFailed(db: Database, refundId: string): Promise<void> {
  const [found] = await db.select({ reservationId: payments.reservationId }).from(payments).where(eq(payments.refundId, refundId));
  if (!found) return;
  await db.transaction(async (tx) => {
    await tx.select({ id: reservations.id }).from(reservations).where(eq(reservations.id, found.reservationId)).for("update");
    const updated = await tx
      .update(payments)
      .set({ refundId: null, refundedAt: null, refundDue: false })
      .where(eq(payments.refundId, refundId))
      .returning({ id: payments.id });
    if (updated.length > 0) await syncPaymentState(tx, found.reservationId);
  });
}

/**
 * The success page asks Stripe about the session in its address, in case the webhook is slow. Nothing goes to Stripe
 * unless the session id looks like one, the token is a real Reservation's and the id is the session stored on it (any
 * visitor can put any id in the address); the session must be that Reservation's and be paid.
 */
export async function confirmCardPayment(db: Database, card: CardPayments, accessToken: string, sessionId: string): Promise<void> {
  if (!SESSION_ID.test(sessionId) || !isAccessToken(accessToken)) return;
  const [row] = await db
    .select({ id: reservations.id, checkoutSessionId: reservations.checkoutSessionId })
    .from(reservations)
    .where(eq(reservations.accessToken, accessToken.toLowerCase()));
  // The success URL always carries the stored id, and the webhook records every other session: anything else is not worth
  // a call to Stripe, whose rate limit real payments and refunds share.
  if (!row || row.checkoutSessionId !== sessionId) return;
  const checkout = await card.getCheckout(sessionId);
  if (checkout.reservationId !== row.id || !checkout.paid) return;
  await recordPayment(db, card, {
    method: "card",
    externalId: checkout.id,
    reservationId: row.id,
    amountMinor: checkout.amountMinor,
    paymentIntentId: checkout.paymentIntentId,
  });
}

/** How a Reservation was paid, for its screens: the oldest payment that is not refunded, and whether it is to be given back. */
export type PaidWith = { method: PaymentMethod; refundDue: boolean };

/**
 * For each of the Reservations that has a payment not refunded: how it was paid (the oldest such payment), in one query.
 * A Reservation with none is not in the map. Callers show it for a "paid" Reservation only.
 */
export async function paidWith(db: Queryable, reservationIds: number[]): Promise<Map<number, PaidWith>> {
  const found = new Map<number, PaidWith>();
  if (reservationIds.length === 0) return found;
  const rows = await db
    .select({ reservationId: payments.reservationId, method: payments.method, refundDue: payments.refundDue })
    .from(payments)
    .where(and(inArray(payments.reservationId, reservationIds), isNull(payments.refundedAt)))
    .orderBy(asc(payments.id));
  for (const { reservationId, method, refundDue } of rows) {
    if (!found.has(reservationId)) found.set(reservationId, { method, refundDue });
  }
  return found;
}

/**
 * The earliest Cutoff of the Bake Runs that the items take from, with the days' own numbers (`runOfDay`). Null when no
 * item has a run: a run cannot vanish under a Reservation that is not cancelled, so that means no limit is known, and
 * the caller treats the Reservation as refundable.
 */
export async function earliestCutoff(
  db: Queryable,
  items: { productId: number; bakeDate: string; ovenTime: string }[],
): Promise<Date | null> {
  if (items.length === 0) return null;
  // In id order, as the availability rules read it.
  const schedule = await db
    .select()
    .from(standardSchedule)
    .where(inArray(standardSchedule.productId, [...new Set(items.map((item) => item.productId))]))
    .orderBy(asc(standardSchedule.id));
  const dates = items.map((item) => item.bakeDate).sort();
  const overrides = await loadRunOverrides(db, dates[0], dates[dates.length - 1]);

  let earliest: Date | null = null;
  for (const item of items) {
    const run = runsOn(
      schedule.filter((entry) => entry.productId === item.productId),
      item.bakeDate,
      overrides,
    ).find((candidate) => candidate.ovenTime === item.ovenTime);
    if (!run) continue;
    const cutoff = cutoffAt(item.bakeDate, run.ovenTime, run.cutoffHours);
    if (earliest === null || cutoff < earliest) earliest = cutoff;
  }
  return earliest;
}

/** The items of a Reservation as `earliestCutoff` wants them. */
export function itemsOf(db: Queryable, reservationId: number) {
  return db
    .select({ productId: reservationItems.productId, bakeDate: reservationItems.bakeDate, ovenTime: reservationItems.ovenTime })
    .from(reservationItems)
    .where(eq(reservationItems.reservationId, reservationId));
}
