import { type NextRequest, NextResponse } from "next/server";
import { getServices } from "@/lib/services";
import { confirmCardPayment } from "@/payments/service";
import { isAccessToken } from "@/reservations/access-token";

/**
 * Where Stripe sends the Customer after paying (`success_url`, with `?session_id=`). The payment is checked with Stripe
 * now, in case the webhook is slow, and the Customer goes on to the confirmation page whatever the answer: a failure is
 * only logged, because the webhook will record the payment anyway.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }): Promise<NextResponse> {
  const { token } = await params;
  if (!isAccessToken(token)) return new NextResponse(null, { status: 404 });

  const { db, card } = getServices();
  try {
    await confirmCardPayment(db, card, token, request.nextUrl.searchParams.get("session_id") ?? "");
  } catch (error) {
    console.error(`card payment: the success page could not check the payment (${error instanceof Error ? error.name : "error"})`);
  }
  // A relative Location: the browser resolves it against the address it came to.
  return new NextResponse(null, { status: 303, headers: { location: `/rezervace/${token.toLowerCase()}` } });
}
