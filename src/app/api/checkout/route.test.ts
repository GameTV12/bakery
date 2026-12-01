import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CART_COOKIE } from "@/cart/cookie";
import { loadAvailabilityInput } from "@/db/availability";
import { getDb } from "@/db/client";
import { categories, products, rateLimitHits, reservations, standardSchedule, user } from "@/db/schema";
import { createFakeIdentity } from "@/identity/fake";
import { getAuth } from "@/lib/auth";
import { type CartState, parse, serialize } from "@/lib/cart";
import { resetClock, setNow } from "@/lib/clock";
import { overrideServices, resetServices } from "@/lib/services";
import { createFakeCard, type FakeCard } from "@/payments/stripe-fake";
import { createFakeTurnstile, FAKE_TURNSTILE_TOKEN } from "@/lib/turnstile";
import { getReservation } from "@/reservations/service";
import { signInWith } from "../../../../tests/support/customer";
import { initDataOf, TEST_BOT_TOKEN } from "../../../../tests/support/init-data";
import { staffCookie } from "../../../../tests/support/staff";
import { POST } from "./route";

const db = getDb();
const NOW = "2026-12-01T10:00:00+01:00";
const IP = "203.0.113.7";
// getAuth() keeps the first instance it builds, so it is one identity for the whole file.
const identity = createFakeIdentity(db);

let rohlik: number;
let velky: number;
let card: FakeCard;

beforeAll(async () => {
  const [category] = await db.insert(categories).values({ slug: "pecivo", name: { cs: "Pečivo" } }).returning();
  const values = { categoryId: category.id, description: { cs: "" } };
  [{ id: rohlik }, { id: velky }] = await db
    .insert(products)
    .values([
      { ...values, slug: "rohlik", name: { cs: "Rohlík" }, priceMinor: 450 },
      { ...values, slug: "velky", name: { cs: "Velký" }, priceMinor: 25_000 },
    ])
    .returning({ id: products.id });
  await db.insert(standardSchedule).values(
    [rohlik, velky].map((productId) => ({
      productId,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      ovenTime: "06:00",
      cutoffHours: 12,
      counterStock: 1000,
    })),
  );
});

beforeEach(async () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", TEST_BOT_TOKEN);
  setNow(NOW);
  card = createFakeCard();
  overrideServices({ turnstile: createFakeTurnstile(), identity, card });
  await db.delete(reservations);
  await db.delete(rateLimitHits);
  await db.delete(user);
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetServices();
  resetClock();
});

const cartOf = (productId: number, quantity: number): CartState["carts"][number] => ({
  lines: [{ productId, quantity }],
  pickup: null,
});

function checkout(
  fields: Record<string, string> = {},
  { cart = { carts: [cartOf(rohlik, 2)] }, ip = IP, cookie }: { cart?: CartState; ip?: string; cookie?: string } = {},
) {
  const form = new FormData();
  const all = {
    cart: "0",
    date: "2026-12-02",
    time: "12:00",
    name: "Jana Nováková",
    phone: "777 123 456",
    note: "",
    "cf-turnstile-response": FAKE_TURNSTILE_TOKEN,
    ...fields,
  };
  for (const [name, value] of Object.entries(all)) form.set(name, value);
  return POST(
    new NextRequest("http://localhost/api/checkout", {
      method: "POST",
      body: form,
      headers: {
        cookie: [`${CART_COOKIE}=${encodeURIComponent(serialize(cart))}`, cookie].filter(Boolean).join("; "),
        "x-forwarded-for": ip,
      },
    }),
  );
}

async function reservedItemCount() {
  return (await loadAvailabilityInput(db, new Date(NOW))).reserved.length;
}

describe("POST /api/checkout", () => {
  it("creates the Reservation, returns the confirmation URL and takes the cart out of the cookie", async () => {
    const cart = { carts: [cartOf(rohlik, 2), cartOf(velky, 1)] };
    const response = await checkout({ cart: "0" }, { cart });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.url).toMatch(/^\/rezervace\/[0-9a-f-]{36}$/);
    const reservation = await getReservation(db, body.url.split("/").pop());
    expect(reservation).toMatchObject({
      status: "confirmed",
      name: "Jana Nováková",
      phone: "+420777123456",
      items: [{ productId: rohlik, quantity: 2 }],
    });

    // The other cart stays.
    const rest = parse(response.cookies.get(CART_COOKIE)?.value);
    expect(rest).toEqual({ carts: [cartOf(velky, 1)] });
  });

  it("returns 403 and creates nothing when the Turnstile check fails", async () => {
    const response = await checkout({ "cf-turnstile-response": "a-bot" });
    expect(response.status).toBe(403);
    expect(await reservedItemCount()).toBe(0);
    expect(response.cookies.get(CART_COOKIE)).toBeUndefined();

    expect((await checkout({ "cf-turnstile-response": "" })).status).toBe(403);
  });

  it("returns 429 for the 11th checkout from one IP within an hour, before Turnstile is asked", async () => {
    for (let i = 0; i < 10; i++) expect((await checkout({ "cf-turnstile-response": "a-bot" })).status).toBe(403);

    // Even a good token is refused now.
    expect((await checkout()).status).toBe(429);
    expect(await reservedItemCount()).toBe(0);
  });

  // The route's status mapping: one row per answer of the service (the rules themselves are tested there).
  it.each([
    { label: "a pickup that has passed", fields: { date: "2026-12-01", time: "09:00" }, status: 409, error: "unavailable", has: "next" },
    { label: "an invalid phone number", fields: { phone: "123" }, status: 422, error: "invalid", has: "fields" },
    { label: "a cart over 2,500 Kč", fields: {}, cart: () => ({ carts: [cartOf(velky, 11)] }), status: 422, error: "call_us" },
    { label: "a cart that is not there", fields: { cart: "3" }, status: 400, error: "no_cart" },
  ] as { label: string; fields: Record<string, string>; cart?: () => CartState; status: number; error: string; has?: string }[])(
    "answers $label with $status",
    async ({ fields, cart, status, error, has }) => {
      const response = await checkout(fields, { cart: cart?.() });
      expect(response.status).toBe(status);
      const body = await response.json();
      expect(body.error).toBe(error);
      if (has) expect(body).toHaveProperty(has);
      expect(await reservedItemCount()).toBe(0);
    },
  );
});

describe("POST /api/checkout with pay=card", () => {
  const velkyCart = (quantity: number) => ({ carts: [cartOf(velky, quantity)] });

  it("also starts the card payment of the new Reservation and answers with the Stripe page", async () => {
    const response = await checkout({ pay: "card" }, { cart: velkyCart(1) });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ url: expect.stringMatching(/^\/rezervace\/[0-9a-f-]{36}$/), status: "confirmed", payUrl: card.sessions[0].url });
    expect(card.sessions).toMatchObject([{ amountMinor: 25_000 }]);
    expect(parse(response.cookies.get(CART_COOKIE)?.value)).toEqual({ carts: [] });
  });

  it("does it for a pending Reservation too", async () => {
    const body = await (await checkout({ pay: "card" }, { cart: velkyCart(3) })).json(); // 750 Kč
    expect(body).toMatchObject({ status: "pending", payUrl: card.sessions[0].url });
  });

  it("gives the ordinary answer without a payUrl when nothing is asked or nothing can be paid", async () => {
    const plain = await (await checkout({}, { cart: velkyCart(1) })).json();
    const under15 = await (await checkout({ pay: "card" })).json(); // two Rohlíky, 9 Kč
    const other = await (await checkout({ pay: "transfer" }, { cart: velkyCart(1) })).json();
    overrideServices({ card: { ...card, available: false } });
    const withoutStripe = await (await checkout({ pay: "card" }, { cart: velkyCart(1) })).json();

    for (const body of [plain, under15, other, withoutStripe]) {
      expect(body).toEqual({ url: expect.stringMatching(/^\/rezervace\//), status: "confirmed" });
    }
    expect(card.sessions).toEqual([]);
  });

  it("keeps the Reservation and gives the ordinary answer when Stripe fails", async () => {
    card.failNext("createCheckout");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await checkout({ pay: "card" }, { cart: velkyCart(1) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: expect.stringMatching(/^\/rezervace\//), status: "confirmed" });
    expect((await db.select().from(reservations)).length).toBe(1);
    expect(error).toHaveBeenCalled();
  });

  it("starts no payment for a cart above 2,500 Kč: nothing is created", async () => {
    const response = await checkout({ pay: "card" }, { cart: velkyCart(11) });
    expect(response.status).toBe(422);
    expect(card.sessions).toEqual([]);
  });
});

describe("POST /api/checkout from the Telegram Mini App", () => {
  const LUCIE = { id: 279058397, first_name: "Lucie" };
  const stored = () => db.select().from(reservations);
  const signedNow = () => initDataOf(LUCIE, new Date(NOW));

  it("ties the Reservation to the Telegram account, with the channel web: a typed number is not verified", async () => {
    const response = await checkout({ initData: signedNow() });

    expect(response.status).toBe(200);
    expect(await stored()).toMatchObject([{ channel: "web", telegramUserId: LUCIE.id, customerPhone: "+420777123456" }]);
  });

  it("is a normal Guest checkout without init data, with an empty one, and for the next Customer", async () => {
    expect((await checkout()).status).toBe(200);
    expect((await checkout({ initData: "" })).status).toBe(200);
    expect((await checkout({ initData: signedNow() })).status).toBe(200);
    expect((await checkout()).status).toBe(200);

    const rows = (await stored()).sort((a, b) => a.id - b.id);
    expect(rows.map((row) => row.telegramUserId)).toEqual([null, null, LUCIE.id, null]);
    expect(rows.every((row) => row.channel === "web")).toBe(true);
  });

  it("answers 401 telegram and creates nothing for init data that is not valid or too old", async () => {
    const old = initDataOf(LUCIE, new Date(new Date(NOW).getTime() - 24 * 3_600_000 - 1000));
    for (const initData of ["rubbish", initDataOf(LUCIE, new Date(NOW), "1:other-token"), old]) {
      const response = await checkout({ initData });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "telegram" });
      expect(response.cookies.get(CART_COOKIE)).toBeUndefined();
    }
    expect(await stored()).toEqual([]);
  });

  it("checks the init data after the rate limit and before Turnstile", async () => {
    // Invalid init data wins over a bad Turnstile token ...
    expect((await checkout({ initData: "rubbish", "cf-turnstile-response": "a-bot" })).status).toBe(401);
    // ... and Turnstile still applies to valid init data.
    expect((await checkout({ initData: signedNow(), "cf-turnstile-response": "a-bot" })).status).toBe(403);
    expect(await stored()).toEqual([]);

    await db.delete(rateLimitHits);
    for (let i = 0; i < 10; i++) await checkout({ initData: "rubbish" });
    expect((await checkout({ initData: "rubbish" })).status).toBe(429);
  });
});

describe("POST /api/checkout from a signed-in Customer", () => {
  const stored = () => db.select().from(reservations);

  it("ties the Reservation to the user and to the Telegram account they signed in with, with the channel web", async () => {
    const { cookie } = await signInWith(getAuth(), "telegram");
    const response = await checkout({}, { cookie });

    expect(response.status).toBe(200);
    const [signedIn] = await db.select().from(user);
    expect(await stored()).toMatchObject([
      { channel: "web", userId: signedIn.id, telegramUserId: 100200300, customerPhone: "+420777123456" },
    ]);
  });

  it("ties the Reservation of a Google Customer to the user only", async () => {
    const { cookie } = await signInWith(getAuth(), "google");
    expect((await checkout({}, { cookie })).status).toBe(200);
    const [signedIn] = await db.select().from(user);
    expect(await stored()).toMatchObject([{ channel: "web", userId: signedIn.id, telegramUserId: null }]);
  });

  it("lets valid init data of the Mini App win over the session, which is then ignored", async () => {
    const { cookie } = await signInWith(getAuth(), "google");
    const lucie = { id: 279058397, first_name: "Lucie" };
    expect((await checkout({ initData: initDataOf(lucie, new Date(NOW)) }, { cookie })).status).toBe(200);
    expect(await stored()).toMatchObject([{ channel: "web", userId: null, telegramUserId: lucie.id }]);
  });

  it("treats a Staff member who looks at the shop as a Guest", async () => {
    expect((await checkout({}, { cookie: await staffCookie() })).status).toBe(200);
    expect(await stored()).toMatchObject([{ channel: "web", userId: null, telegramUserId: null }]);
  });

  it("treats a session that has expired or is garbage as a Guest", async () => {
    expect((await checkout({}, { cookie: "better-auth.session_token=garbage" })).status).toBe(200);
    expect(await stored()).toMatchObject([{ userId: null, telegramUserId: null }]);
  });
});
