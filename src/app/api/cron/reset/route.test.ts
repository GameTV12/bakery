import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { products, reservations } from "@/db/schema";
import { seedDemo } from "@/db/seed";
import { resetClock, setNow } from "@/lib/clock";
import { config as proxyConfig } from "@/proxy";
import { E2E_FIXED_NOW } from "../../../../../tests/support/database";
import { GET } from "./route";

const db = getDb();
const SECRET = "cron-secret-only-for-vitest-0123456789";

function call(authorization?: string) {
  const headers: Record<string, string> = authorization === undefined ? {} : { authorization };
  return GET(new NextRequest("http://localhost/api/cron/reset", { headers }));
}

/** Seeds the demo, then adds one Reservation the seed does not own. */
async function seedWithExtraReservation(): Promise<void> {
  await seedDemo(db);
  await db.insert(reservations).values({
    pickupCode: "R-9999",
    status: "confirmed",
    channel: "web",
    customerName: "Host navíc",
    customerPhone: "+420700999999",
    pickupDate: "2026-12-01",
    pickupTime: "12:00",
    createdAt: new Date(E2E_FIXED_NOW),
  });
}

async function extraReservationExists(): Promise<boolean> {
  const rows = await db.select({ code: reservations.pickupCode }).from(reservations);
  return rows.some((r) => r.code === "R-9999");
}

beforeEach(async () => {
  setNow(E2E_FIXED_NOW);
  process.env.CRON_SECRET = SECRET;
  await seedWithExtraReservation();
});

afterEach(() => {
  resetClock();
  delete process.env.CRON_SECRET;
});

describe("GET /api/cron/reset", () => {
  it("answers 401 without an Authorization header, and resets nothing", async () => {
    const response = await call();
    expect(response.status).toBe(401);
    expect(await extraReservationExists()).toBe(true);
  });

  it("answers 401 for a wrong secret, a secret without Bearer, and a secret of another length", async () => {
    for (const header of [`Bearer ${SECRET.replace(/.$/, "x")}`, SECRET, `Bearer ${SECRET}extra`, "Bearer ", "Bearer"]) {
      expect((await call(header)).status, header).toBe(401);
    }
    expect(await extraReservationExists()).toBe(true);
  });

  it("refuses with 500 when CRON_SECRET is not set (or empty), even for a header that matches the empty secret", async () => {
    delete process.env.CRON_SECRET;
    expect((await call("Bearer undefined")).status).toBe(500);
    process.env.CRON_SECRET = "";
    expect((await call("Bearer ")).status).toBe(500);
    expect((await call()).status).toBe(500);
    expect(await extraReservationExists()).toBe(true);
  });

  it("with the right secret, answers 200 and puts the whole seed back: the Reservation added before is gone", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await extraReservationExists()).toBe(false);
    // The generated Reservations are back too: the full seed has far more than the story.
    expect((await db.select({ id: reservations.id }).from(reservations)).length).toBeGreaterThan(100);
    expect((await db.select({ id: products.id }).from(products)).length).toBeGreaterThan(30);
  });
});

describe("how the route is reached", () => {
  it("is called by Vercel Cron once a night, from vercel.json", () => {
    const config = JSON.parse(readFileSync(path.join(process.cwd(), "vercel.json"), "utf8"));
    expect(config.crons).toEqual([{ path: "/api/cron/reset", schedule: "0 2 * * *" }]);
  });

  it("is outside the proxy's matcher, so it needs no Staff session", () => {
    const matches = (pathname: string) =>
      (proxyConfig.matcher as string[]).some((m) => new RegExp(`^${m.replace(/:path\*/, ".*")}$`).test(pathname));
    expect(matches("/api/staff/reservations")).toBe(true);
    expect(matches("/api/cron/reset")).toBe(false);
  });
});
