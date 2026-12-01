import { createHash } from "node:crypto";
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

/** The Customer's IP behind Vercel's proxy: the first entry of x-forwarded-for, then x-real-ip, then one shared key. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * A sliding-window rate limit that lives in Postgres, because serverless instances share no memory.
 * An attempt is allowed when fewer than `limit` allowed attempts were made in the last `windowMs`,
 * and only allowed attempts are recorded. So the rule is exactly "at most `limit` per `who` in any
 * window": a client that keeps retrying is let in once its earlier attempts leave the window, and a flood
 * adds no rows. `who` is the IP of a web client, or the chat id of a Telegram chat (the IP behind a
 * webhook is Telegram's); it is stored only as a SHA-256 hash.
 * The count and the insert run in one transaction under a lock on the (bucket, key) pair, so
 * simultaneous attempts cannot slip past the limit.
 */
export async function rateLimit(
  db: Database,
  bucket: string,
  who: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): Promise<{ allowed: boolean }> {
  const key = createHash("sha256").update(who).digest("hex");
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
