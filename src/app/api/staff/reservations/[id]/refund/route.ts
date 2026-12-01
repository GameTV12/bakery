import type { NextRequest } from "next/server";
import { getServices } from "@/lib/services";
import { refundReservation } from "@/payments/service";
import { reservationAction } from "@/staff/http";

/** Staff give a payment back after the Cutoff. A plain form post from the desk; it answers 303 back to the day. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return reservationAction(request, params, (db, id) => refundReservation(db, getServices().card, id));
}
