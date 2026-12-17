import { createHmac } from "node:crypto";
import { and, count, eq, gt, lte, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { rateLimitHits } from "@/db/schema";
import { now } from "./clock";

/** Web checkout: 10 attempts per IP per hour (spec: Anti-spam). */
export const CHECKOUT_LIMIT = { limit: 10, windowMs: 3_600_000 };

/** The assistant: 30 messages per 10 minutes, per IP on the website and per chat in Telegram (spec: Anti-spam). */
export const ASSISTANT_LIMIT = { limit: 30, windowMs: 600_000 };

/** Voice clips: 5 per minute, per IP on the website and per chat in Telegram. A bucket of its own, so a clip never uses up a message. */
export const VOICE_LIMIT = { limit: 5, windowMs: 60_000 };

/** Staff sign-in: 20 attempts per IP per 15 minutes (Better Auth's own limiter does not see the form's calls). */
export const STAFF_SIGN_IN_LIMIT = { limit: 20, windowMs: 900_000 };

/** Eight 16-bit groups of an IPv6 address, or null when it is not one. A dotted IPv4 tail counts as the last two groups. */
function ipv6Groups(address: string): number[] | null {
  const sides = address.split("::");
  if (sides.length > 2) return null;
  const parse = (part: string, last: boolean): number[] | null => {
    if (part === "") return [];
    const groups: number[] = [];
    const pieces = part.split(":");
    for (const [index, piece] of pieces.entries()) {
      const dotted = piece.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
      if (dotted && last && index === pieces.length - 1) {
        const octets = dotted.slice(1).map(Number);
        if (octets.some((octet) => octet > 255)) return null;
        groups.push(octets[0] * 256 + octets[1], octets[2] * 256 + octets[3]);
      } else if (/^[0-9a-f]{1,4}$/i.test(piece)) {
        groups.push(parseInt(piece, 16));
      } else {
        return null;
      }
    }
    return groups;
  };
  const head = parse(sides[0], sides.length === 1);
  const tail = sides.length === 2 ? parse(sides[1], true) : [];
  if (!head || !tail) return null;
  if (sides.length === 1) return head.length === 8 ? head : null;
  // "::" stands for at least one group of zeros.
  const missing = 8 - head.length - tail.length;
  return missing >= 1 ? [...head, ...Array<number>(missing).fill(0), ...tail] : null;
}

/**
 * What a client is limited as. An IPv4 address is its own key. An IPv6 client owns a whole /64 (2^64 addresses) and could
 * rotate through it to escape every limit, so its key is the /64 prefix; an IPv4-mapped one (`::ffff:a.b.c.d`) is the
 * IPv4 address. Anything that is not an address stays as it is.
 */
function limitedAs(address: string): string {
  if (!address.includes(":")) return address;
  const groups = ipv6Groups(address);
  if (!groups) return address;
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return [groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255].join(".");
  }
  return `${groups.slice(0, 4).map((group) => group.toString(16)).join(":")}::/64`;
}

/**
 * The Customer's IP behind Vercel's proxy: the first entry of x-forwarded-for, then x-real-ip, then one shared key.
 * An IPv6 address is returned as its /64 prefix (see `limitedAs`).
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = forwarded || headers.get("x-real-ip")?.trim();
  return address ? limitedAs(address) : "unknown";
}

/**
 * A sliding-window rate limit that lives in Postgres, because serverless instances share no memory.
 * An attempt is allowed when fewer than `limit` allowed attempts were made in the last `windowMs`,
 * and only allowed attempts are recorded. So the rule is exactly "at most `limit` per `who` in any
 * window": a client that keeps retrying is let in once its earlier attempts leave the window, and a flood
 * adds no rows. `who` is the IP of a web client, or the chat id of a Telegram chat (the IP behind a
 * webhook is Telegram's); it is stored only as an HMAC-SHA256 under a key derived from BETTER_AUTH_SECRET (a plain hash of an IPv4
 * address is reversed by hashing all 2^32 of them).
 * The count and the insert run in one transaction under a lock on the (bucket, key) pair, so
 * simultaneous attempts cannot slip past the limit.
 */
export async function rateLimit(
  db: Database,
  bucket: string,
  who: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): Promise<{ allowed: boolean }> {
  const key = createHmac("sha256", `rate-limit:${process.env.BETTER_AUTH_SECRET ?? ""}`).update(who).digest("hex");
  const at = now();
  const windowStart = new Date(at.getTime() - windowMs);

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${bucket}:${key}`}, 0))`);
    // Attempts that have left the window are of no use to anyone.
    await tx.delete(rateLimitHits).where(and(eq(rateLimitHits.bucket, bucket), lte(rateLimitHits.hitAt, windowStart)));
    const [{ attempts }] = await tx
      .select({ attempts: count() })
      .from(rateLimitHits)
      .where(and(eq(rateLimitHits.bucket, bucket), eq(rateLimitHits.key, key), gt(rateLimitHits.hitAt, windowStart)));
    const allowed = attempts < limit;
    if (allowed) await tx.insert(rateLimitHits).values({ bucket, key, hitAt: at });
    return { allowed };
  });
}
