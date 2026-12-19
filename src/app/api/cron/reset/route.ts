import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { seedDemo } from "@/db/seed";

// The full seed takes about half a second on the local database; Neon in Frankfurt with Vercel in fra1 is slower, and
// the first request of a cold start adds the connection. 60 seconds is a wide margin, and the longest the other routes ask for.
export const maxDuration = 60;

const noStore = { "Cache-Control": "no-store" };

/** Compares the whole header with `Bearer <secret>` in constant time (a different length is rejected first). */
function isAuthorized(authorization: string | null, secret: string): boolean {
  if (authorization === null) return false;
  const given = Buffer.from(authorization);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * The nightly reset of the demo: Vercel Cron calls it with GET (`vercel.json`) and, when `CRON_SECRET` is set in the project,
 * sends `Authorization: Bearer <CRON_SECRET>`. It runs the same seed as `npm run db:seed`. The proxy does not cover `/api/cron`,
 * so no Staff session is needed: the secret is the only way in. Without a secret configured it refuses (500) rather than run
 * for anyone; with a missing or wrong header it answers 401. Neither the secret nor the header is ever logged.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "not_configured" }, { status: 500, headers: noStore });
  if (!isAuthorized(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  }
  try {
    await seedDemo(getDb());
  } catch (error) {
    // The name only: a database error's message has the statement and its values.
    console.error(`cron reset: the seed failed (${error instanceof Error ? error.name : "error"})`);
    return NextResponse.json({ error: "reset_failed" }, { status: 500, headers: noStore });
  }
  return NextResponse.json({ reset: true }, { headers: noStore });
}
