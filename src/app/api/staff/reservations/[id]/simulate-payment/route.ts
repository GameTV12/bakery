import type { NextRequest } from "next/server";
import { simulateIncomingPayment } from "@/payments/bank-feed";
import { reservationAction } from "@/staff/http";

/**
 * Demo only: Staff simulate the bank transfer of a Customer who scanned the QR Platba code. It goes through the same
 * matcher as a real bank feed. A plain form post from the desk; it answers 303 back to the day.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return reservationAction(request, params, (db, id) => simulateIncomingPayment(db, id));
}
