import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { session, user } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { BASE_URL, signInWith } from "../../tests/support/customer";
import { signIn, signOut } from "./actions";
import { createFakeIdentity } from "./fake";
import { NO_IDENTITY } from "./identity";

// A Server Action reads the request's headers. Outside a request there are none, so the test says which cookie it carries.
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  headers: async () => new Headers(cookie ? { cookie } : {}),
}));

const db = getDb();
// getAuth() keeps the first instance it builds, so it is one identity for the whole file.
const identity = createFakeIdentity(db);

beforeEach(async () => {
  cookie = undefined;
  setNow("2026-12-01T10:00:00+01:00");
  overrideServices({ identity });
  await db.delete(user);
});

afterEach(() => {
  resetServices();
  resetClock();
});

/** Where a server action redirects to: redirect() throws an error that carries the address. */
async function redirectOf(action: () => Promise<void>): Promise<string> {
  const error = await action().then(
    () => null,
    (thrown: unknown) => thrown as { digest?: string },
  );
  const [, , to] = (error?.digest ?? "").split(";");
  return to;
}

const form = (provider: string) => {
  const data = new FormData();
  data.set("provider", provider);
  return data;
};

describe("signIn", () => {
  it.each(["telegram", "google"])("gives the address that sends the Customer to %s, through Better Auth's callback", async (provider) => {
    const to = new URL(await signIn(form(provider)));
    expect(to.origin + to.pathname).toBe(`${BASE_URL}/api/auth/callback/${provider}`);
    expect(to.searchParams.get("state")).toBeTruthy();
  });

  it.each(["facebook", "", "constructor", "__proto__"])("refuses the provider %j and gives the address of the menu with an error", async (provider) => {
    expect(await signIn(form(provider))).toBe("/?error=sign_in");
  });

  it("refuses a provider that is not configured", async () => {
    overrideServices({ identity: NO_IDENTITY });
    expect(await signIn(form("google"))).toBe("/?error=sign_in");
  });
});

describe("signOut", () => {
  it("ends the session and goes back to the menu", async () => {
    ({ cookie } = await signInWith(getAuth(), "telegram"));
    expect(await db.select().from(session)).toHaveLength(1);

    expect(await redirectOf(signOut)).toBe("/");
    expect(await db.select().from(session)).toEqual([]);
  });

  it("goes back to the menu also when nobody is signed in", async () => {
    expect(await redirectOf(signOut)).toBe("/");
  });
});
