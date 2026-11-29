import type { NextRequest } from "next/server";
import { pickUpReservation } from "@/reservations/service";
import { reservationAction } from "@/staff/http";
import { pickupViewPath } from "@/staff/paths";

/** Staff hand a Reservation over ("Vydáno"). A plain form post from the pickup view; it answers 303 back to that view. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return reservationAction(request, params, pickUpReservation, (id) => pickupViewPath(id));
}
