import { describe, expect, it, vi } from "vitest";
import { createFakeTurnstile, createRealTurnstile, FAKE_TURNSTILE_TOKEN } from "./turnstile";

const answer = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));
const withSecret = { secret: "secret-key", siteKey: "site-key" };

describe("the real Turnstile verifier", () => {
  it("sends the secret, the token and the IP to Cloudflare and accepts a success", async () => {
    const fetchFn = answer({ success: true });
    const turnstile = createRealTurnstile(withSecret, fetchFn);

    expect(await turnstile.verify("token-1", "203.0.113.7")).toBe(true);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(init.method).toBe("POST");
    const body = new URLSearchParams(init.body as string);
    expect(Object.fromEntries(body)).toEqual({ secret: "secret-key", response: "token-1", remoteip: "203.0.113.7" });
  });

  it("refuses an answer that is not a success", async () => {
    const turnstile = createRealTurnstile(withSecret, answer({ success: false, "error-codes": ["invalid-input-response"] }));
    expect(await turnstile.verify("token-1", "203.0.113.7")).toBe(false);
  });

  it("fails closed without a secret, and then makes no network call", async () => {
    const fetchFn = answer({ success: true });
    expect(await createRealTurnstile({ secret: undefined, siteKey: "k" }, fetchFn).verify("token-1", "203.0.113.7")).toBe(false);
    expect(await createRealTurnstile({ secret: "", siteKey: "k" }, fetchFn).verify("token-1", "203.0.113.7")).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("fails closed with an empty token, and then makes no network call", async () => {
    const fetchFn = answer({ success: true });
    expect(await createRealTurnstile(withSecret, fetchFn).verify("", "203.0.113.7")).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("fails closed on a network error", async () => {
    const down = vi.fn(async () => {
      throw new Error("network down");
    });
    expect(await createRealTurnstile(withSecret, down).verify("t", "203.0.113.7")).toBe(false);
  });

  it("fails closed on a server error with an HTML body", async () => {
    const broken = vi.fn(async () => new Response("<html>", { status: 502 }));
    expect(await createRealTurnstile(withSecret, broken).verify("t", "203.0.113.7")).toBe(false);
  });

  it("fails closed on a server error even when its body says success", async () => {
    expect(await createRealTurnstile(withSecret, answer({ success: true }, 502)).verify("t", "203.0.113.7")).toBe(false);
  });

  it("fails closed on an answer that is not JSON", async () => {
    const odd = vi.fn(async () => new Response("ok", { status: 200 }));
    expect(await createRealTurnstile(withSecret, odd).verify("t", "203.0.113.7")).toBe(false);
  });

  it("tells the form to show the widget with its site key", () => {
    expect(createRealTurnstile(withSecret).widget).toEqual({ fake: false, siteKey: "site-key" });
  });
});

describe("the fake Turnstile verifier", () => {
  it("accepts the one fixed token and rejects everything else", async () => {
    const turnstile = createFakeTurnstile();
    expect(await turnstile.verify(FAKE_TURNSTILE_TOKEN, "203.0.113.7")).toBe(true);
    expect(await turnstile.verify("something-else", "203.0.113.7")).toBe(false);
    expect(await turnstile.verify("", "203.0.113.7")).toBe(false);
  });

  it("tells the form to show no widget", () => {
    expect(createFakeTurnstile().widget).toEqual({ fake: true });
  });
});
