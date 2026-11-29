import { NextResponse } from "next/server";
import type { Database } from "@/db/client";
import { getServices } from "@/lib/services";
import type { StatusChange } from "@/reservations/service";
import { deskPath, parseReservationId } from "./paths";
import { getStaffMember } from "./session";

/** The one answer of every Staff API route without a Staff session. */
export const unauthorized = () => NextResponse.json({ error: "unauthorized" }, { status: 401 });

/**
 * A Staff form button that changes a Reservation: checks the session (the proxy is not the only
 * line of defence), runs the change and sends the browser on with 303, so the page can be reloaded
 * without posting again. By default it goes back to the day of that Reservation on the desk;
 * `target` says another place (the pickup view) from the Reservation's id and pickup day.
 */
export async function reservationAction(
  request: Request,
  params: Promise<{ id: string }>,
  change: (db: Database, id: number) => Promise<StatusChange>,
  target: (id: number, pickupDate: string) => string = (_id, pickupDate) => deskPath(pickupDate),
): Promise<Response> {
  if (!(await getStaffMember(request.headers))) return unauthorized();
  const { id } = await params;
  const reservationId = parseReservationId(id);
  const result: StatusChange = reservationId === null ? { kind: "not_found" } : await change(getServices().db, reservationId);
  if (reservationId === null || result.kind === "not_found") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  // A relative Location: the browser resolves it against the address it posted to.
  return new NextResponse(null, { status: 303, headers: { location: target(reservationId, result.pickupDate) } });
}
