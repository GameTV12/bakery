import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetClock, setNow } from "@/lib/clock";
import { eventOf, paidEvent, refundFailedEvent, sessionObject, sign } from "../../tests/support/stripe";
import { createRealCard } from "./stripe";
import { createFakeCard, FAKE_STRIPE_WEBHOOK_SECRET } from "./stripe-fake";

const NOW = "2026-12-01T10:00:00+01:00";
const SECRET_KEY = "sk_test_secret";
const WEBHOOK_SECRET = "whsec_real_test_secret";

beforeEach(() => setNow(NOW));
afterEach(resetClock);

/** What the Stripe API answers: JSON with a status. */
const answer = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));

type Call = [url: string, init: RequestInit];
const firstCall = (fetchFn: ReturnType<typeof answer>) => fetchFn.mock.calls[0] as unknown as Call;
const formOf = (init: RequestInit) => Object.fromEntries(new URLSearchParams(init.body as string));

const real = (fetchFn: typeof fetch, keys = { secretKey: SECRET_KEY, webhookSecret: WEBHOOK_SECRET }) => createRealCard(keys, fetchFn);

const SESSION = {
  id: "cs_test_a1",
  object: "checkout.session",
  status: "open",
  payment_status: "unpaid",
  currency: "czk",
  amount_total: 250_000,
  payment_intent: null,
  metadata: { reservation_id: "7" },
  url: "https://checkout.stripe.com/c/pay/cs_test_a1",
};

describe("the real card client", () => {
  it("is available only with both keys", () => {
    expect(real(answer({}) as never).available).toBe(true);
    expect(real(answer({}) as never, { secretKey: SECRET_KEY, webhookSecret: "" }).available).toBe(false);
    expect(real(answer({}) as never, { secretKey: "", webhookSecret: WEBHOOK_SECRET }).available).toBe(false);
  });

  it("creates a hosted Checkout Session in CZK for one line, without the Customer's name, phone or note", async () => {
    const fetchFn = answer(SESSION);

    const created = await real(fetchFn as never).createCheckout({
      reservationId: 7,
      pickupCode: "R-1234",
      amountMinor: 250_000,
      locale: "cs",
      successUrl: "https://bakery8.test/rezervace/tok/zaplaceno?session_id={CHECKOUT_SESSION_ID}",
      cancelUrl: "https://bakery8.test/rezervace/tok",
      expiresAt: new Date("2026-12-01T11:00:00+01:00"),
    });

    expect(created).toEqual({ id: "cs_test_a1", url: SESSION.url });
    const [url, init] = firstCall(fetchFn);
    expect(url).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe(`Bearer ${SECRET_KEY}`);
    expect(formOf(init)).toEqual({
      mode: "payment",
      "allowed_payment_method_types[0]": "card",
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "czk",
      "line_items[0][price_data][unit_amount]": "250000",
      "line_items[0][price_data][product_data][name]": "Bakery8 – rezervace R-1234",
      "adaptive_pricing[enabled]": "false",
      "metadata[reservation_id]": "7",
      expires_at: String(Math.floor(new Date("2026-12-01T11:00:00+01:00").getTime() / 1000)),
      locale: "cs",
      success_url: "https://bakery8.test/rezervace/tok/zaplaceno?session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://bakery8.test/rezervace/tok",
    });
  });

  it.each([
    ["en", "en"],
    ["ru", "ru"],
    ["vi", "vi"],
    ["uk", "auto"],
  ] as const)("asks Stripe for the language %s as %s", async (locale, expected) => {
    const fetchFn = answer(SESSION);
    await real(fetchFn as never).createCheckout({
      reservationId: 7,
      pickupCode: "R-1234",
      amountMinor: 5000,
      locale,
      successUrl: "https://x/ok",
      cancelUrl: "https://x/no",
      expiresAt: new Date("2026-12-01T11:00:00+01:00"),
    });
    expect(formOf(firstCall(fetchFn)[1]).locale).toBe(expected);
  });

  it.each([
    ["en", "Bakery8 – reservation R-1234"],
    ["vi", "Bakery8 – đơn đặt trước R-1234"],
    ["uk", "Bakery8 – резервація R-1234"],
    ["ru", "Bakery8 – бронирование R-1234"],
  ] as const)("names the line of the payment page in the language %s", async (locale, name) => {
    const fetchFn = answer(SESSION);
    await real(fetchFn as never).createCheckout({
      reservationId: 7,
      pickupCode: "R-1234",
      amountMinor: 5000,
      locale,
      successUrl: "https://x/ok",
      cancelUrl: "https://x/no",
      expiresAt: new Date("2026-12-01T11:00:00+01:00"),
    });
    expect(formOf(firstCall(fetchFn)[1])["line_items[0][price_data][product_data][name]"]).toBe(name);
  });

  it("reads a session: its status, whether it is paid, the Reservation, the PaymentIntent and the amount", async () => {
    const paid = { ...SESSION, status: "complete", payment_status: "paid", payment_intent: "pi_1", url: null };
    const fetchFn = answer(paid);

    expect(await real(fetchFn as never).getCheckout("cs_test_a1")).toEqual({
      id: "cs_test_a1",
      status: "complete",
      url: null,
      paid: true,
      reservationId: 7,
      paymentIntentId: "pi_1",
      amountMinor: 250_000,
    });
    const [url, init] = firstCall(fetchFn);
    expect(url).toBe("https://api.stripe.com/v1/checkout/sessions/cs_test_a1");
    expect(init.method).toBe("GET");
  });

  it("does not count a payment in another currency as paid", async () => {
    const eur = { ...SESSION, status: "complete", payment_status: "paid", currency: "eur" };
    expect((await real(answer(eur) as never).getCheckout("cs_test_a1")).paid).toBe(false);
  });

  it("refunds the whole PaymentIntent and gives back the refund id", async () => {
    const fetchFn = answer({ id: "re_1", object: "refund", status: "succeeded" });

    expect(await real(fetchFn as never).refund("pi_1")).toBe("re_1");
    const [url, init] = firstCall(fetchFn);
    expect(url).toBe("https://api.stripe.com/v1/refunds");
    expect(formOf(init)).toEqual({ payment_intent: "pi_1" });
  });

  const alreadyRefunded = {
    error: { type: "invalid_request_error", code: "charge_already_refunded", message: "Charge ch_1 has already been refunded." },
  };

  it("counts a charge that was refunded already as done, and gives the id of its newest refund", async () => {
    // The first call made the refund but timed out: the repeat is told it is refunded, and the list knows the id.
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(Response.json(alreadyRefunded, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ object: "list", data: [{ id: "re_7", object: "refund" }], has_more: false, url: "/v1/refunds" }));

    expect(await real(fetchFn as never).refund("pi_1")).toBe("re_7");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const [url, init] = fetchFn.mock.calls[1] as unknown as Call;
    expect(init.method).toBe("GET");
    const query = new URL(url);
    expect(query.origin + query.pathname).toBe("https://api.stripe.com/v1/refunds");
    expect(Object.fromEntries(query.searchParams)).toEqual({ payment_intent: "pi_1", limit: "1" });
  });

  it("gives no refund id for a charge that was refunded already when Stripe lists no refund", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(Response.json(alreadyRefunded, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ object: "list", data: [], has_more: false, url: "/v1/refunds" }));
    expect(await real(fetchFn as never).refund("pi_1")).toBeNull();
  });

  it("rejects when Stripe refuses a refund for any other reason", async () => {
    const fetchFn = answer({ error: { type: "invalid_request_error", message: "No such payment_intent" } }, 404);
    await expect(real(fetchFn as never).refund("pi_x")).rejects.toThrow();
  });

  it("rejects, and sends nothing, without a key", async () => {
    const fetchFn = answer({});
    const card = real(fetchFn as never, { secretKey: "", webhookSecret: "" });
    await expect(card.refund("pi_1")).rejects.toThrow();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("reading a webhook", () => {
  const card = real(answer({}) as never);
  const session = { id: "cs_test_a1", reservationId: 7, amountMinor: 250_000 };
  const read = (signed: { body: string; signature: string | null }) => card.readEvent(signed.body, signed.signature);

  it("gives the paid session of checkout.session.completed and of async_payment_succeeded", async () => {
    for (const type of ["checkout.session.completed", "checkout.session.async_payment_succeeded"]) {
      const event = await read(paidEvent(session, { type, secret: WEBHOOK_SECRET }));
      expect(event).toEqual({
        kind: "paid",
        checkout: {
          id: "cs_test_a1",
          status: "complete",
          url: null,
          paid: true,
          reservationId: 7,
          paymentIntentId: "pi_cs_test_a1",
          amountMinor: 250_000,
        },
      });
    }
  });

  it("gives the id of a refund that failed", async () => {
    const signed = sign(eventOf("refund.failed", { id: "re_9", object: "refund" }), { secret: WEBHOOK_SECRET });
    expect(await read(signed)).toEqual({ kind: "refund_failed", refundId: "re_9" });
  });

  it.each([
    ["another type", () => sign(eventOf("charge.succeeded", sessionObject(session)), { secret: WEBHOOK_SECRET })],
    ["a session that is not paid", () => paidEvent({ ...session, paymentStatus: "unpaid" }, { secret: WEBHOOK_SECRET })],
    ["no Reservation id", () => paidEvent({ ...session, reservationId: null }, { secret: WEBHOOK_SECRET })],
    ["a Reservation id that is rubbish", () => paidEvent({ ...session, reservationId: "7; DROP" }, { secret: WEBHOOK_SECRET })],
    ["another currency", () => paidEvent({ ...session, currency: "eur" }, { secret: WEBHOOK_SECRET })],
  ])("ignores %s", async (_name, make) => {
    expect(await read(make())).toEqual({ kind: "ignored" });
  });

  it("gives nothing for a wrong, missing, malformed or too old signature, or a body that was changed", async () => {
    const good = paidEvent(session, { secret: WEBHOOK_SECRET });
    expect(await read({ body: good.body, signature: null })).toBeNull();
    expect(await read({ body: good.body, signature: "rubbish" })).toBeNull();
    expect(await read(paidEvent(session, { secret: "whsec_other" }))).toBeNull();
    expect(await read({ body: good.body.replace("250000", "100"), signature: good.signature })).toBeNull();
    // Five minutes is the most the SDK accepts, counted from the test clock.
    expect(await read(paidEvent(session, { secret: WEBHOOK_SECRET, at: new Date("2026-12-01T09:54:59+01:00") }))).toBeNull();
    expect(await read(paidEvent(session, { secret: WEBHOOK_SECRET, at: new Date("2026-12-01T09:55:01+01:00") }))).not.toBeNull();
  });

  it("gives nothing without a webhook secret", async () => {
    const withoutSecret = real(answer({}) as never, { secretKey: SECRET_KEY, webhookSecret: "" });
    const signed = paidEvent(session, { secret: WEBHOOK_SECRET });
    expect(await withoutSecret.readEvent(signed.body, signed.signature)).toBeNull();
  });
});

describe("the fake card client", () => {
  const params = (reservationId = 1) => ({
    reservationId,
    pickupCode: "R-1234",
    amountMinor: 5000,
    locale: "cs" as const,
    successUrl: "https://x/ok?session_id={CHECKOUT_SESSION_ID}",
    cancelUrl: "https://x/no",
    expiresAt: new Date("2026-12-01T11:00:00+01:00"),
  });

  it("keeps a session open until the test pays or expires it, and reads it like the real one", async () => {
    const card = createFakeCard();
    const { id, url } = await card.createCheckout(params(4));
    expect(id).toMatch(/^cs_test_[A-Za-z0-9_]+$/);
    expect(await card.getCheckout(id)).toMatchObject({ status: "open", paid: false, url, reservationId: 4, amountMinor: 5000 });

    card.pay(id);
    expect(await card.getCheckout(id)).toMatchObject({ status: "complete", paid: true, paymentIntentId: expect.stringMatching(/^pi_/) });

    const other = await card.createCheckout(params(5));
    card.expire(other.id);
    expect(await card.getCheckout(other.id)).toMatchObject({ status: "expired", paid: false });
    expect(other.id).not.toBe(id);
  });

  it("pays at once in the mode that Playwright uses, and its url is the success URL", async () => {
    const card = createFakeCard({ autoPay: true });
    const { id, url } = await card.createCheckout(params(4));
    expect(url).toBe(`https://x/ok?session_id=${id}`);
    expect(await card.getCheckout(id)).toMatchObject({ paid: true });
  });

  it("answers a second refund of the same PaymentIntent the way the real client does: with the id of the first refund", async () => {
    const card = createFakeCard();
    const { id } = await card.createCheckout(params());
    const { paymentIntentId } = card.pay(id);

    const first = await card.refund(paymentIntentId!);
    expect(first).toMatch(/^re_/);
    expect(await card.refund(paymentIntentId!)).toBe(first);
    expect(card.calls.filter((call) => call.method === "refund")).toHaveLength(2);
    expect(card.refunds).toEqual([{ id: first, paymentIntentId }]);
  });

  it("fails the next call of a method, once", async () => {
    const card = createFakeCard();
    card.failNext("createCheckout");
    await expect(card.createCheckout(params())).rejects.toThrow();
    await expect(card.createCheckout(params())).resolves.toBeDefined();
  });

  it("refuses an amount under 15 Kč, as Stripe does", async () => {
    await expect(createFakeCard().createCheckout({ ...params(), amountMinor: 1499 })).rejects.toThrow();
  });

  it("verifies real signatures with its own secret", async () => {
    const card = createFakeCard();
    const signed = paidEvent({ id: "cs_test_x", reservationId: 1, amountMinor: 5000 });
    expect(await card.readEvent(signed.body, signed.signature)).toMatchObject({ kind: "paid" });
    const wrong = paidEvent({ id: "cs_test_x", reservationId: 1, amountMinor: 5000 }, { secret: `${FAKE_STRIPE_WEBHOOK_SECRET}x` });
    expect(await card.readEvent(wrong.body, wrong.signature)).toBeNull();
  });
});

describe("the helper that signs events", () => {
  it("makes a refund.failed event that the fake reads", async () => {
    const signed = refundFailedEvent("re_1");
    expect(await createFakeCard().readEvent(signed.body, signed.signature)).toEqual({ kind: "refund_failed", refundId: "re_1" });
  });
});
