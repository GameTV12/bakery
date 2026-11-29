import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { resetClock, setNow } from "@/lib/clock";
import { getCounterReservation } from "@/reservations/counter";
import { type Catalog, insertCatalog, insertReservation } from "../../../../../../../tests/support/reservation-rows";
import { staffCookie } from "../../../../../../../tests/support/staff";
import { POST } from "./route";

// One smoke test: the route is a thin wrapper over pickUpReservation, whose rules are tested at the
// service (src/reservations/pickup.test.ts). Who may call it is tested in
// src/staff/route-protection.test.ts.

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";
let catalog: Catalog;
let cookie: string;

beforeAll(async () => {
  catalog = await insertCatalog(db);
  cookie = await staffCookie();
});

beforeEach(() => setNow(NOW));
afterEach(() => resetClock());

const pickUp = (reservationId: string) =>
  POST(new NextRequest(`http://localhost/api/staff/reservations/${reservationId}/pickup`, { method: "POST", headers: { cookie } }), {
    params: Promise.resolve({ id: reservationId }),
  });

describe("POST /api/staff/reservations/[id]/pickup", () => {
  it("marks the Reservation picked up and sends the browser to its pickup view (303)", async () => {
    const id = await insertReservation(db, catalog, { status: "confirmed" });

    const response = await pickUp(String(id));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`/staff/vydej/${id}`);
    expect((await getCounterReservation(db, id))?.status).toBe("picked_up");
  });

  it("answers 404 for an id that is not a number or not a Reservation", async () => {
    expect((await pickUp("abc")).status).toBe(404);
    expect((await pickUp("999999")).status).toBe(404);
  });
});
