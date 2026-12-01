import { type NextRequest, NextResponse } from "next/server";
import { getServices } from "@/lib/services";
import { markRefundFailed, recordPayment } from "@/payments/service";

/**
 * The Stripe webhook. The signature is checked against the raw body (400, and then nothing happens), and an event is
 * handled by the payment service, which is idempotent: Stripe delivers an event again until it is answered with 2xx.
 * Only a failure to handle it is a 500 (logged without anything personal), so that Stripe tries again.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const { db, card } = getServices();
  const body = await request.text();
  const event = await card.readEvent(body, request.headers.get("stripe-signature"));
  if (!event) return NextResponse.json({ error: "invalid_signature" }, { status: 400 });

  try {
    if (event.kind === "paid") {
      const { id, reservationId, amountMinor, paymentIntentId } = event.checkout;
      await recordPayment(db, card, { method: "card", externalId: id, reservationId, amountMinor, paymentIntentId });
    } else if (event.kind === "refund_failed") {
      await markRefundFailed(db, event.refundId);
    }
  } catch (error) {
    // The name only: a database error's message has the statement and its values.
    console.error(`stripe webhook: ${event.kind} was not handled (${error instanceof Error ? error.name : "error"})`);
    return NextResponse.json({ error: "not_handled" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
