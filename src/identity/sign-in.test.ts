import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { account, reservations, session, telegramPhones, user } from "@/db/schema";
import { now, resetClock, setNow } from "@/lib/clock";
import { createAuth } from "@/lib/auth";
import { BASE_URL, cookieOf, signInWith, startSignIn } from "../../tests/support/customer";
import { createFakeIdentity, type FakeIdentity } from "./fake";
import { signTestIdToken } from "./fake-keys";
import { createRealIdentity, NO_IDENTITY } from "./identity";

const db = getDb();
let identity: FakeIdentity;
let auth: ReturnType<typeof createAuth>;

beforeEach(async () => {
  setNow("2026-12-01T10:00:00+01:00");
  await db.delete(reservations);
  await db.delete(telegramPhones);
  await db.delete(user);
  identity = createFakeIdentity(db);
  auth = createAuth(db, identity);
});

afterEach(() => resetClock());

const sessionOf = (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) });
const users = () => db.select().from(user);

describe("signing in with Telegram", () => {
  it("opens a session of a user with no role, and remembers the account and the phone it shared", async () => {
    const { callback, cookie } = await signInWith(auth, "telegram");
    expect(callback.status).toBe(302);
    expect(new URL(callback.headers.get("location")!, BASE_URL).pathname).toBe("/");

    const current = await sessionOf(cookie);
    expect(current?.user).toMatchObject({ name: "Tereza Testová", email: "100200300@telegram.invalid", emailVerified: false });
    expect((current?.user as { role?: string | null }).role ?? null).toBeNull();

    const [row] = await db.select().from(account).where(eq(account.userId, current!.user.id));
    expect(row).toMatchObject({ providerId: "telegram", accountId: "100200300" });
    expect(await db.select().from(telegramPhones)).toMatchObject([
      { telegramUserId: 100200300, phone: "+420700000901" },
    ]);
  });

  it("is the same user the second time", async () => {
    const first = await sessionOf((await signInWith(auth, "telegram")).cookie);
    const second = await sessionOf((await signInWith(auth, "telegram")).cookie);
    expect(second?.user.id).toBe(first?.user.id);
    expect(await users()).toHaveLength(1);
    expect(await db.select().from(account)).toHaveLength(1);
  });

  it("keeps the phone when a later sign-in shares none, and replaces it with another one", async () => {
    await signInWith(auth, "telegram");

    identity.customers.telegram.phone = null;
    expect((await sessionOf((await signInWith(auth, "telegram")).cookie))?.user.name).toBe("Tereza Testová");
    expect((await db.select().from(telegramPhones))[0].phone).toBe("+420700000901");

    identity.customers.telegram.phone = "+420700000902";
    await signInWith(auth, "telegram");
    expect(await db.select().from(telegramPhones)).toMatchObject([{ telegramUserId: 100200300, phone: "+420700000902" }]);
  });

  it.each([
    ["a wrong audience", { aud: "somebody-else" }],
    ["a wrong issuer", { iss: "https://evil.example" }],
    ["an expired token", { exp: 1 }],
    ["an account that is not a number", { id: "abc" }],
  ])("makes no user and no session for %s", async (_label, claims) => {
    identity.customers.telegram.claims = claims;
    const { callback, cookie } = await signInWith(auth, "telegram");
    expect(callback.headers.get("location")).toContain("error=");
    expect(cookie).not.toContain("session_token");
    expect(await users()).toEqual([]);
    expect(await db.select().from(session)).toEqual([]);
    expect(await db.select().from(telegramPhones)).toEqual([]);
  });

  it("refuses a Telegram ID token that is sent to the sign-in directly", async () => {
    const idToken = await signTestIdToken({
      iss: "https://oauth.telegram.org",
      aud: "8000000001",
      id: 100200300,
      exp: Math.floor(now().getTime() / 1000) + 300,
    });
    const response = await startSignIn(auth, "telegram", { idToken: { token: idToken } });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(cookieOf(response)).not.toContain("session_token");
    expect(await users()).toEqual([]);
  });
});

describe("signing in with Google", () => {
  it("opens a session of a user with no role and no phone", async () => {
    const { cookie } = await signInWith(auth, "google");
    const current = await sessionOf(cookie);
    expect(current?.user).toMatchObject({ name: "Gustav Testovací", email: "gustav.testovaci@customers.test" });
    expect((current?.user as { role?: string | null }).role ?? null).toBeNull();
    expect(await db.select().from(telegramPhones)).toEqual([]);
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
    for (const provider of ["google", "telegram"]) {
      const response = await startSignIn(none, provider);
      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(cookieOf(response)).toBe("");
    }
  });

  it.each([
    ["nothing", {}, []],
    ["only the client id of Google", { GOOGLE_CLIENT_ID: "id" }, []],
    ["Google", { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" }, ["google"]],
    ["Telegram", { TELEGRAM_LOGIN_CLIENT_ID: "123", TELEGRAM_LOGIN_CLIENT_SECRET: "secret" }, ["telegram"]],
    [
      "both",
      { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s", TELEGRAM_LOGIN_CLIENT_ID: "1", TELEGRAM_LOGIN_CLIENT_SECRET: "s" },
      ["google", "telegram"],
    ],
  ])("of the real identity with %s: %j", (_label, env, expected) => {
    expect(createRealIdentity(db, env).providers).toEqual(expected);
  });

  it("send the Customer to Google and to Telegram, with no request made to either", async () => {
    const real = createAuth(
      db,
      createRealIdentity(db, {
        GOOGLE_CLIENT_ID: "google-id",
        GOOGLE_CLIENT_SECRET: "google-secret",
        TELEGRAM_LOGIN_CLIENT_ID: "8123456789",
        TELEGRAM_LOGIN_CLIENT_SECRET: "telegram-secret",
      }),
    );

    const google = new URL(((await (await startSignIn(real, "google")).json()) as { url: string }).url);
    expect(google.origin + google.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(google.searchParams.get("client_id")).toBe("google-id");
    expect(google.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "openid", "profile"]);

    const telegram = new URL(((await (await startSignIn(real, "telegram")).json()) as { url: string }).url);
    expect(telegram.origin + telegram.pathname).toBe("https://oauth.telegram.org/auth");
    expect(telegram.searchParams.get("client_id")).toBe("8123456789");
    expect(telegram.searchParams.get("scope")?.split(" ").sort()).toEqual(["openid", "phone", "profile"]);
    expect(telegram.searchParams.get("code_challenge_method")).toBe("S256");
    expect(telegram.searchParams.get("redirect_uri")).toBe(`${BASE_URL}/api/auth/callback/telegram`);
  });
});

describe("a signed-in Customer", () => {
  it("cannot make themselves Staff by updating their own user", async () => {
    const { cookie } = await signInWith(auth, "google");
    await auth.handler(
      new Request(`${BASE_URL}/api/auth/update-user`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE_URL, cookie },
        body: JSON.stringify({ name: "Boss", role: "owner" }),
      }),
    );
    const [row] = await users();
    expect(row.role).toBeNull();
  });
});
