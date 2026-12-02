import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { bakePlanVisits, user } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { bakerCookie, customerCookie, staffCookie } from "../../tests/support/staff";
import { markPlanSeen } from "./actions";
import { lastPlanVisit } from "./visits";

// A Server Action reads the session from the request's headers. Outside a request there are none,
// so the test says which cookie the request carries.
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  headers: async () => new Headers(cookie ? { cookie } : {}),
}));

const db = getDb();
const DAY = "2026-12-01";
const instant = (time: string) => new Date(`${DAY}T${time}:00+01:00`);

let staffId: string;

beforeAll(async () => {
  cookie = await staffCookie();
  [{ id: staffId }] = await db.select({ id: user.id }).from(user);
});

beforeEach(async () => {
  await db.delete(bakePlanVisits);
  setNow(`${DAY}T14:00:00+01:00`);
});

afterEach(() => resetClock());

describe("markPlanSeen", () => {
  it("records the visit of the signed-in Staff member at the instant the page was read", async () => {
    await markPlanSeen(DAY, instant("13:59").toISOString());
    expect(await lastPlanVisit(db, staffId, DAY)).toEqual(instant("13:59"));
  });

  it("is harmless when called twice, as React strict mode does", async () => {
    await markPlanSeen(DAY, instant("13:59").toISOString());
    await markPlanSeen(DAY, instant("13:59").toISOString());
    expect(await lastPlanVisit(db, staffId, DAY)).toEqual(instant("13:59"));
  });

  it("does not accept an instant in the future: it records now", async () => {
    await markPlanSeen(DAY, instant("23:00").toISOString());
    expect(await lastPlanVisit(db, staffId, DAY)).toEqual(instant("14:00"));
  });

  it("records now when the instant is not a date", async () => {
    await markPlanSeen(DAY, "yesterday");
    expect(await lastPlanVisit(db, staffId, DAY)).toEqual(instant("14:00"));
  });

  it("does nothing for a day that is not a real date", async () => {
    await markPlanSeen("2026-02-30", instant("13:00").toISOString());
    await markPlanSeen("not-a-day", instant("13:00").toISOString());
    await markPlanSeen("", instant("13:00").toISOString());
    expect(await db.select().from(bakePlanVisits)).toEqual([]);
  });

  it("records the visit of a baker under the baker's own user id", async () => {
    const own = cookie;
    cookie = await bakerCookie();
    const [{ id: bakerId }] = await db.select({ id: user.id }).from(user).where(eq(user.role, "baker"));

    await markPlanSeen(DAY, instant("13:30").toISOString());
    cookie = own;

    expect(bakerId).not.toBe(staffId);
    expect(await lastPlanVisit(db, bakerId, DAY)).toEqual(instant("13:30"));
    expect(await lastPlanVisit(db, staffId, DAY)).toBeNull();
  });

  it.each([
    ["no session", () => undefined],
    ["a Customer session (no role)", () => customerCookie()],
  ])("records nothing and redirects to sign-in with %s", async (_name, makeCookie) => {
    const own = cookie;
    cookie = await makeCookie();
    await expect(markPlanSeen(DAY, instant("13:00").toISOString())).rejects.toThrow(/NEXT_REDIRECT/);
    cookie = own;
    expect(await db.select().from(bakePlanVisits)).toEqual([]);
  });
});
