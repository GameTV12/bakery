import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { categories, products, reservationItems, reservations } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { listDay } from "@/reservations/desk";
import { staffCookie } from "../../../../../../../tests/support/staff";
import { POST } from "./route";

// One smoke test: the route is a thin wrapper over confirmReservation, whose rules are tested at the
// service (src/reservations/confirm-decline.test.ts). Who may call it is tested in
// src/staff/route-protection.test.ts.

const db = getDb();
const DAY = "2026-12-01";
let id: number;
let cookie: string;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const [product] = await db
    .insert(products)
    .values({ slug: "rohlik", categoryId: category.id, name: { cs: "Rohlík" }, description: { cs: "" }, priceMinor: 450 })
    .returning({ id: products.id });
  cookie = await staffCookie();
  setNow(`${DAY}T10:00:00+01:00`);
  const [row] = await db
    .insert(reservations)
    .values({
      pickupCode: "R-1234",
      status: "pending",
      channel: "web",
      customerName: "Jana Nováková",
      customerPhone: "+420777123456",
      pickupDate: DAY,
      pickupTime: "12:00",
      createdAt: new Date(`${DAY}T08:00:00+01:00`),
    })
    .returning({ id: reservations.id });
  id = row.id;
  await db
    .insert(reservationItems)
    .values({ reservationId: id, productId: product.id, quantity: 20, unitPriceMinor: 450, bakeDate: DAY, ovenTime: "06:00" });
});

beforeEach(() => setNow(`${DAY}T10:00:00+01:00`));
afterEach(() => resetClock());

const confirm = (reservationId: string) =>
  POST(new NextRequest(`http://localhost/api/staff/reservations/${reservationId}/confirm`, { method: "POST", headers: { cookie } }), {
    params: Promise.resolve({ id: reservationId }),
  });

describe("POST /api/staff/reservations/[id]/confirm", () => {
  it("confirms the Reservation and sends the browser back to its day on the desk (303)", async () => {
    const response = await confirm(String(id));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`/staff?den=${DAY}`);
    expect((await listDay(db, DAY)).find((r) => r.id === id)?.status).toBe("confirmed");
  });

  it("answers 404 for an id that is not a number or not a Reservation", async () => {
    expect((await confirm("abc")).status).toBe(404);
    expect((await confirm("999999")).status).toBe(404);
  });
});
