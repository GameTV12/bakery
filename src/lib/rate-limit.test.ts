import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { rateLimitHits } from "@/db/schema";
import { resetClock, setNow } from "./clock";
import { clientIp, rateLimit } from "./rate-limit";

const db = getDb();
const HOUR = { limit: 10, windowMs: 3_600_000 };

beforeEach(async () => {
  setNow("2026-12-01T10:00:00+01:00");
  await db.delete(rateLimitHits);
});

afterEach(() => resetClock());

async function hit(ip: string, bucket = "checkout") {
  return (await rateLimit(db, bucket, ip, HOUR)).allowed;
}

describe("rateLimit", () => {
  it("allows 10 attempts in an hour and refuses the 11th", async () => {
    for (let i = 0; i < 10; i++) expect(await hit("203.0.113.7")).toBe(true);
    expect(await hit("203.0.113.7")).toBe(false);
    expect(await hit("203.0.113.7")).toBe(false);
  });

  it("counts every IP and every bucket on its own", async () => {
    for (let i = 0; i < 10; i++) await hit("203.0.113.7");
    expect(await hit("203.0.113.8")).toBe(true);
    expect(await hit("203.0.113.7", "assistant")).toBe(true);
  });

  it("is a sliding window: an attempt leaves it one hour after it was made", async () => {
    for (let i = 0; i < 10; i++) await hit("203.0.113.7");
    setNow("2026-12-01T10:59:00+01:00");
    expect(await hit("203.0.113.7")).toBe(false);

    // The ten from 10:00 are an hour old and gone. The refused attempt at 10:59 was not recorded.
    setNow("2026-12-01T11:00:00+01:00");
    for (let i = 0; i < 10; i++) expect(await hit("203.0.113.7")).toBe(true);
    expect(await hit("203.0.113.7")).toBe(false);
  });

  it("does not extend the wait for a client that keeps trying", async () => {
    for (let i = 0; i < 10; i++) await hit("203.0.113.7");
    for (let minute = 1; minute < 60; minute += 6) {
      setNow(new Date(Date.parse("2026-12-01T10:00:00+01:00") + minute * 60_000));
      expect(await hit("203.0.113.7")).toBe(false);
    }
    setNow("2026-12-01T11:00:00+01:00");
    expect(await hit("203.0.113.7")).toBe(true);
  });

  it("lets simultaneous attempts through no more than the limit", async () => {
    const results = await Promise.all(Array.from({ length: 4 }, () => hit("203.0.113.9")));
    expect(results.every(Boolean)).toBe(true);
    const many = await Promise.all(Array.from({ length: 12 }, () => hit("203.0.113.10")));
    expect(many.filter(Boolean)).toHaveLength(10);
  });

  it("never stores the IP itself", async () => {
    await hit("203.0.113.7");
    const rows = await db.select().from(rateLimitHits);
    expect(rows).toHaveLength(1);
    expect(rows[0].key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows)).not.toContain("203.0.113.7");
  });
});

describe("clientIp", () => {
  it("takes the first entry of x-forwarded-for", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "x-real-ip": "10.0.0.2" });
    expect(clientIp(headers)).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip, then to one shared key", () => {
    expect(clientIp(new Headers({ "x-real-ip": "203.0.113.8" }))).toBe("203.0.113.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
