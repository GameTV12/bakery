import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { account, reservations, session, user } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { createAuth } from "@/lib/auth";
import { BASE_URL, cookieOf, signInWith, startSignIn } from "../../tests/support/customer";
import { createFakeIdentity, type FakeIdentity } from "./fake";
import { createRealIdentity, NO_IDENTITY } from "./identity";

const db = getDb();
let identity: FakeIdentity;
let auth: ReturnType<typeof createAuth>;

beforeEach(async () => {
  setNow("2026-12-01T10:00:00+01:00");
  await db.delete(reservations);
  await db.delete(user);
  identity = createFakeIdentity();
  auth = createAuth(db, identity);
});

afterEach(() => resetClock());

const sessionOf = (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) });
const users = () => db.select().from(user);

describe("signing in with Google", () => {
  it("opens a session of a user with no role", async () => {
    const { cookie } = await signInWith(auth, "google");
    const current = await sessionOf(cookie);
    expect(current?.user).toMatchObject({ name: "Gustav Testovací", email: "gustav.testovaci@customers.test" });
    expect((current?.user as { role?: string | null }).role ?? null).toBeNull();
    const [row] = await db.select().from(account).where(eq(account.userId, current!.user.id));
    expect(row).toMatchObject({ providerId: "google", accountId: "fake-google-1" });
  });

  it("does not get into the user who has the same e-mail address, the owner or another Customer", async () => {
    await db.insert(user).values({ id: "owner-1", name: "Owner", email: identity.customers.google.email, emailVerified: true, role: "owner" });
    const { callback, cookie } = await signInWith(auth, "google");

    expect(callback.headers.get("location")).toContain("error=");
    expect(cookie).not.toContain("session_token");
    expect(await db.select().from(session)).toEqual([]);
    expect(await db.select().from(account)).toEqual([]);
    expect(await users()).toMatchObject([{ id: "owner-1", role: "owner" }]);
  });
});

describe("the providers", () => {
  it("are only the configured ones", async () => {
    const none = createAuth(db, NO_IDENTITY);
    const response = await startSignIn(none, "google");
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(cookieOf(response)).toBe("");
  });

  it.each([
    ["nothing", {}, []],
    ["only the client id of Google", { GOOGLE_CLIENT_ID: "id" }, []],
    ["Google", { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" }, ["google"]],
  ])("of the real identity with %s: %j", (_label, env, expected) => {
    expect(createRealIdentity(env).providers).toEqual(expected);
  });

  it("send the Customer to Google, with no request made to it", async () => {
    const real = createAuth(
      db,
      createRealIdentity({
        GOOGLE_CLIENT_ID: "google-id",
        GOOGLE_CLIENT_SECRET: "google-secret",
      }),
    );

    const google = new URL(((await (await startSignIn(real, "google")).json()) as { url: string }).url);
    expect(google.origin + google.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(google.searchParams.get("client_id")).toBe("google-id");
    expect(google.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "openid", "profile"]);
  });
});

// The mounted handler answers every endpoint of Better Auth. The app calls all but a few of them server-side through
// `auth.api.*`, which `disabledPaths` does not touch, so over HTTP only these are open.
const OPEN_OVER_HTTP = ["/error", "/ok", "/get-session", "/sign-out", "/sign-in/social"];

describe("the endpoints over HTTP", () => {
  it("are all disabled, except the ones that the sign-in flows use", () => {
    const real = createAuth(
      db,
      createRealIdentity({
        GOOGLE_CLIENT_ID: "google-id",
        GOOGLE_CLIENT_SECRET: "google-secret",
      }),
    );
    const paths = Object.values(real.api as unknown as Record<string, { path?: string }>)
      .map((endpoint) => endpoint.path)
      // Server-only endpoints have no path. A path with a parameter is the callback of a provider.
      .filter((path): path is string => typeof path === "string" && !/[:*]/.test(path));
    expect(paths).toContain("/sign-in/social");

    // Exact in both directions: a new endpoint is open or disabled, and an entry that is no endpoint any more is stale.
    const disabled = real.options.disabledPaths ?? [];
    expect(paths.filter((path) => !OPEN_OVER_HTTP.includes(path) && !disabled.includes(path))).toEqual([]);
    expect(disabled.filter((path) => !paths.includes(path))).toEqual([]);
    expect(OPEN_OVER_HTTP.filter((path) => !paths.includes(path))).toEqual([]);
    expect(OPEN_OVER_HTTP.filter((path) => disabled.includes(path))).toEqual([]);
  });

  it("answer 404 for the ones that leak or change other people's data, and change nothing", async () => {
    await db.insert(user).values({ id: "owner-1", name: "Owner", email: "owner@bakery.test", emailVerified: true, role: "owner" });
    const { cookie } = await signInWith(auth, "google");
    const before = await db.select().from(session);

    const get = await auth.handler(new Request(`${BASE_URL}/api/auth/list-sessions`, { headers: { cookie } }));
    expect(get.status).toBe(404);

    for (const [path, body] of [
      ["update-user", { name: "Renamed" }],
      ["change-password", { currentPassword: "x", newPassword: "another-long-password", revokeOtherSessions: true }],
      ["revoke-sessions", {}],
    ] as const) {
      const response = await auth.handler(
        new Request(`${BASE_URL}/api/auth/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: BASE_URL, cookie },
          body: JSON.stringify(body),
        }),
      );
      expect(response.status).toBe(404);
    }
    expect((await users()).map((row) => row.name).sort()).toEqual(["Gustav Testovací", "Owner"]);
    expect(await db.select().from(session)).toEqual(before);
    expect((await sessionOf(cookie))?.user.name).toBe("Gustav Testovací");
  });
});

describe("a signed-in Customer", () => {
  it("cannot make themselves Staff by updating their own user", async () => {
    const { cookie } = await signInWith(auth, "google");
    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth/update-user`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE_URL, cookie },
        body: JSON.stringify({ name: "Boss", role: "owner" }),
      }),
    );
    expect(response.status).toBe(404);
    const [row] = await users();
    expect(row.role).toBeNull();
    expect(row.name).toBe("Gustav Testovací");
  });
});
