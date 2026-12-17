import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { account, rateLimitHits, user } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { rateLimit, STAFF_SIGN_IN_LIMIT } from "@/lib/rate-limit";
import { signInPath } from "@/staff/paths";
import { signIn } from "./actions";

// A Server Action reads the request's headers. Outside a request there are none, so the test says which IP it comes from.
let ip = "203.0.113.20";
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": ip }),
}));

const db = getDb();
const EMAIL = "owner-signin@bakery8.test";
const PASSWORD = "test-password-0123";
const STAFF_SIGN_IN = STAFF_SIGN_IN_LIMIT;

beforeEach(async () => {
  setNow("2026-12-01T10:00:00+01:00");
  ip = "203.0.113.20";
  await db.delete(rateLimitHits);
  await db.delete(user);
  const id = randomUUID();
  await db.insert(user).values({ id, name: "Owner", email: EMAIL, emailVerified: true, role: "owner" });
  await db
    .insert(account)
    .values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(PASSWORD) });
});

afterEach(() => resetClock());

/** Where the action redirects to: redirect() throws an error that carries the address. */
async function submit(password: string, next = "/staff/vydej"): Promise<string> {
  const data = new FormData();
  data.set("email", EMAIL);
  data.set("password", password);
  data.set("next", next);
  const error = await signIn(data).then(
    () => null,
    (thrown: unknown) => thrown as { digest?: string },
  );
  const [, , to] = (error?.digest ?? "").split(";");
  return to;
}

describe("the Staff sign-in form", () => {
  it("sends Staff on with the right password, and back with the error flag for a wrong one", async () => {
    expect(await submit(PASSWORD)).toBe("/staff/vydej");
    expect(await submit("wrong-password-0123")).toBe(signInPath("/staff/vydej", true));
  });

  it("refuses the 21st attempt in 15 minutes from one IP, also with the right password", async () => {
    for (let i = 0; i < 20; i++) expect((await rateLimit(db, "staff-sign-in", ip, STAFF_SIGN_IN)).allowed).toBe(true);

    expect(await submit(PASSWORD)).toBe(signInPath("/staff/vydej", true));

    // Another IP is not affected, and the window passes.
    ip = "203.0.113.21";
    expect(await submit(PASSWORD)).toBe("/staff/vydej");
    ip = "203.0.113.20";
    setNow("2026-12-01T10:15:01+01:00");
    expect(await submit(PASSWORD)).toBe("/staff/vydej");
  });

  it("counts every attempt, wrong or right, against the limit", async () => {
    for (let i = 0; i < 20; i++) await submit("wrong-password-0123");
    expect(await submit(PASSWORD)).toBe(signInPath("/staff/vydej", true));
  });
});
