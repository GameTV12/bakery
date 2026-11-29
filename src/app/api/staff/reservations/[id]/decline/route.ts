import type { NextRequest } from "next/server";
import { declineReservation } from "@/reservations/service";
import { reservationAction } from "@/staff/http";

/** Staff decline a pending Reservation. A plain form post from the desk; it answers 303 back to the day. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return reservationAction(request, params, declineReservation);
}
