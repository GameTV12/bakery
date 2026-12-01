import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { bankMovements, categories, products, reservations, standardSchedule } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { createReservation, getReservation } from "@/reservations/service";
import { staffCookie } from "../../../../../../../tests/support/staff";
import { POST } from "./route";

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";

let dort: number;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  [{ id: dort }] = await db
    .insert(products)
    .values({ slug: "dort", categoryId: category.id, name: { cs: "Dort" }, description: { cs: "" }, priceMinor: 25_000 })
    .returning({ id: products.id });
  await db
    .insert(standardSchedule)
    .values({ productId: dort, weekdays: [1, 2, 3, 4, 5, 6, 7], ovenTime: "06:00", cutoffHours: 12, counterStock: 1000 });
});

beforeEach(async () => {
  setNow(NOW);
  await db.delete(reservations);
  await db.delete(bankMovements);
});

afterEach(() => resetClock());

async function unpaid() {
  const result = await createReservation(db, {
    channel: "web",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    lines: [{ productId: dort, quantity: 1 }],
    pickup: { date: "2026-12-02", time: "12:00" },
  });
  if (result.kind !== "created") throw new Error("not created");
  const [row] = await db.select().from(reservations);
  return { accessToken: result.accessToken, id: row.id };
}

async function simulate(id: string, cookie?: string) {
  return POST(
    new NextRequest(`http://localhost/api/staff/reservations/${id}/simulate-payment`, { method: "POST", headers: cookie ? { cookie } : {} }),
    { params: Promise.resolve({ id }) },
  );
}

describe("POST /api/staff/reservations/[id]/simulate-payment", () => {
  it("pays the Reservation through the bank feed and sends Staff to the day on the desk", async () => {
    const { accessToken, id } = await unpaid();

    const response = await simulate(String(id), await staffCookie());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/staff?den=2026-12-02");
    expect(await getReservation(db, accessToken)).toMatchObject({ paymentState: "paid", paidBy: "bank_transfer" });
  });

  it("pays once for a second click, and answers 404 for an unknown Reservation", async () => {
    const { id } = await unpaid();
    const cookie = await staffCookie();

    await simulate(String(id), cookie);
    expect((await simulate(String(id), cookie)).status).toBe(303);
    expect((await simulate("999999", cookie)).status).toBe(404);
    expect((await simulate("abc", cookie)).status).toBe(404);

    expect(await db.select().from(bankMovements)).toHaveLength(1);
  });

  it("answers 401 without a Staff session and pays nothing", async () => {
    const { accessToken, id } = await unpaid();
    expect((await simulate(String(id))).status).toBe(401);
    expect(await getReservation(db, accessToken)).toMatchObject({ paymentState: "unpaid" });
  });
});
