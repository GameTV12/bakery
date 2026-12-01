import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { reservations, telegramPhones, user } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { signInWith } from "../../tests/support/customer";
import { customerCookie, staffCookie } from "../../tests/support/staff";
import { getCustomer } from "./customer";
import { createFakeIdentity, type FakeIdentity } from "./fake";

const db = getDb();
// getAuth() keeps the first instance it builds, so it is one identity for the whole file.
const identity: FakeIdentity = createFakeIdentity(db);

beforeEach(async () => {
  overrideServices({ identity });
  identity.customers.telegram.phone = "+420700000901";
  setNow("2026-12-01T10:00:00+01:00");
  await db.delete(reservations);
  await db.delete(telegramPhones);
  await db.delete(user);
});

afterEach(() => {
  resetServices();
  resetClock();
});

const customerOf = (cookie: string) => getCustomer(new Headers({ cookie }));

describe("getCustomer", () => {
  it("is null without a session", async () => {
    expect(await getCustomer(new Headers())).toBeNull();
    expect(await customerOf("better-auth.session_token=garbage")).toBeNull();
  });

  it("is null for a Staff member: Staff browsing the shop are Guests", async () => {
    expect(await customerOf(await staffCookie())).toBeNull();
  });

  it("is the user of a session with no role, with no Telegram account or phone for a user of email and password", async () => {
    const found = await customerOf(await customerCookie());
    expect(found).toMatchObject({ name: "Customer", telegramUserId: null, phone: null });
  });

  it("is the Google Customer, with no Telegram account and no phone", async () => {
    const { cookie } = await signInWith(getAuth(), "google");
    expect(await customerOf(cookie)).toEqual({
      userId: expect.any(String),
      name: "Gustav Testovací",
      telegramUserId: null,
      phone: null,
    });
  });

  it("is the Telegram Customer, with the account and the phone it shared", async () => {
    const { cookie } = await signInWith(getAuth(), "telegram");
    expect(await customerOf(cookie)).toEqual({
      userId: expect.any(String),
      name: "Tereza Testová",
      telegramUserId: 100200300,
      phone: "+420700000901",
    });
  });

  it("has no phone when the Telegram Customer shared none", async () => {
    identity.customers.telegram.phone = null;
    const { cookie } = await signInWith(getAuth(), "telegram");
    expect(await customerOf(cookie)).toMatchObject({ telegramUserId: 100200300, phone: null });
  });
});
