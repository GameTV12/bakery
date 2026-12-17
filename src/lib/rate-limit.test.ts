import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

describe("the stored key", () => {
  it("is neither the IP nor its plain SHA-256, which anyone can reverse by hashing every IPv4 address", async () => {
    await hit("203.0.113.7");
    const [row] = await db.select().from(rateLimitHits);
    expect(row.key).toMatch(/^[0-9a-f]{64}$/);
    expect(row.key).not.toBe(createHash("sha256").update("203.0.113.7").digest("hex"));
  });

  it("depends on BETTER_AUTH_SECRET, and is the same for the same IP under one secret", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "secret-one");
    await hit("203.0.113.7");
    await hit("203.0.113.7");
    vi.stubEnv("BETTER_AUTH_SECRET", "secret-two");
    await hit("203.0.113.7");
    vi.unstubAllEnvs();
    const keys = (await db.select().from(rateLimitHits)).map((row) => row.key);
    expect(keys).toHaveLength(3);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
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

  // An IPv6 client owns a whole /64 (2^64 addresses) and can rotate through it, so its prefix is the key.
  it.each([
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002:ffff:ffff:ffff:ffff", "2001:db8:1:2::/64"],
    ["2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["2001:db8:0:0:1::", "2001:db8:0:0::/64"],
    ["2001:db8:1:2:3::", "2001:db8:1:2::/64"],
    ["::1", "0:0:0:0::/64"],
    ["::", "0:0:0:0::/64"],
    ["fe80::1", "fe80:0:0:0::/64"],
    ["64:ff9b::203.0.113.7", "64:ff9b:0:0::/64"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["::FFFF:203.0.113.7", "203.0.113.7"],
    ["::ffff:cb00:7107", "203.0.113.7"],
    ["0:0:0:0:0:ffff:203.0.113.7", "203.0.113.7"],
    ["203.0.113.7", "203.0.113.7"],
    ["unknown", "unknown"],
    ["not-an-ip", "not-an-ip"],
    ["1:2:3", "1:2:3"],
    ["1::2::3", "1::2::3"],
    ["1.2.3.4::1", "1.2.3.4::1"],
    ["::ffff:300.0.113.7", "::ffff:300.0.113.7"],
    ["12345::1", "12345::1"],
    ["g::1", "g::1"],
    ["1:2:3:4:5:6:7:8:9", "1:2:3:4:5:6:7:8:9"],
    ["1:2:3:4:5:6:7::8", "1:2:3:4:5:6:7::8"],
  ])("keys %s as %s", (address, key) => {
    expect(clientIp(new Headers({ "x-forwarded-for": `${address}, 10.0.0.1` }))).toBe(key);
  });

  it("keys an IPv6 x-real-ip by its /64 too, and two addresses of one /64 get one key", () => {
    expect(clientIp(new Headers({ "x-real-ip": "2001:db8:1:2::9" }))).toBe("2001:db8:1:2::/64");
    const one = clientIp(new Headers({ "x-forwarded-for": "2001:db8:1:2:1::1" }));
    const other = clientIp(new Headers({ "x-forwarded-for": "2001:db8:1:2:9::9" }));
    const neighbour = clientIp(new Headers({ "x-forwarded-for": "2001:db8:1:3::1" }));
    expect(one).toBe(other);
    expect(neighbour).not.toBe(one);
  });
});
