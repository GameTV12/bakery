import type { NextRequest } from "next/server";
import { confirmReservation } from "@/reservations/service";
import { reservationAction } from "@/staff/http";

/** Staff confirm a pending Reservation. A plain form post from the desk; it answers 303 back to the day. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return reservationAction(request, params, confirmReservation);
}
