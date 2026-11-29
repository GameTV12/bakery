import { NextResponse } from "next/server";
import type { Database } from "@/db/client";
import { getServices } from "@/lib/services";
import type { StatusChange } from "@/reservations/service";
import { deskPath } from "./paths";
import { getStaffMember } from "./session";

/** The one answer of every Staff API route without a Staff session. */
export const unauthorized = () => NextResponse.json({ error: "unauthorized" }, { status: 401 });

/**
 * A Staff form button that changes a Reservation: checks the session (the proxy is not the only
 * line of defence), runs the change and sends the browser back to the day of that Reservation on
 * the desk with 303, so the page can be reloaded without posting again.
 */
export async function reservationAction(
  request: Request,
  params: Promise<{ id: string }>,
  change: (db: Database, id: number) => Promise<StatusChange>,
): Promise<Response> {
  if (!(await getStaffMember(request.headers))) return unauthorized();
  const { id } = await params;
  const result: StatusChange = /^\d{1,9}$/.test(id) ? await change(getServices().db, Number(id)) : { kind: "not_found" };
  if (result.kind === "not_found") return NextResponse.json({ error: "not_found" }, { status: 404 });
  // A relative Location: the browser resolves it against the address it posted to.
  return new NextResponse(null, { status: 303, headers: { location: deskPath(result.pickupDate) } });
}
