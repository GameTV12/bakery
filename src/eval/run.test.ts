import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import { seedDemo } from "@/db/seed";
import { earliestPickup, fitsAt, isBookable } from "@/lib/availability";
import { resetClock, setNow } from "@/lib/clock";
import { createFakeModel, type Model } from "@/lib/model";
import { match, request, scripted } from "../../tests/support/assistant";
import { E2E_FIXED_NOW } from "../../tests/support/database";
import { EVAL_CASES, type EvalCase } from "./cases";
import { GatewayRefused, type EvalWorld, loadEvalWorld, runCase } from "./run";
import { scoreCase } from "./score";

// The runner against the seeded demo at the fixed instant, with the fake model: never a real one.

const db = getDb();
let world: EvalWorld;
const byId = (id: string) => EVAL_CASES.find((c) => c.id === id)!;
const productId = (slug: string) => [...world.slugById].find(([, s]) => s === slug)![0];
const noPause = { pause: async () => {} };

beforeAll(async () => {
  setNow(E2E_FIXED_NOW);
  await seedDemo(db);
  resetClock();
  world = await loadEvalWorld(db, new Date(E2E_FIXED_NOW));
});

afterEach(() => vi.restoreAllMocks());

const plainCase = (parts: Partial<EvalCase> = {}): EvalCase => ({
  id: "G99",
  language: "cs",
  kind: "conversation",
  messages: ["rohlíky", "a ještě housku"],
  required: [{ text: "x", check: { kind: "count", op: "atLeast", n: 1 } }],
  forbidden: [],
  desirable: [],
  ...parts,
});

describe("running a case", () => {
  it("runs the messages in turn and keeps every answer as plain data", async () => {
    const model = scripted(
      { reply: "Tady jsou rohlíky.", language: "cs", requests: [request(1, "new", "rohlíky", { quantity: 2 })], matches: [match(1, productId("rohlik"))] },
      { reply: "Ještě houska.", language: "sk", requests: [request(2, "new", "housku")], matches: [match(2, productId("houska"))] },
    );

    const run = await runCase(model, plainCase(), world);

    expect(run.error).toBeNull();
    expect(run.answers).toHaveLength(2);
    expect(run.answers[0]).toMatchObject({
      kind: "answer",
      language: "cs",
      locale: "cs",
      reply: "Tady jsou rohlíky.",
      cards: [{ slug: "rohlik", category: "Pečivo", quantity: 2, action: "add", phrase: "rohlíky" }],
      notices: [],
      question: null,
    });
    // Slovak is its own language for the scoring, though the engine's sentences are Czech.
    expect(run.answers[1]).toMatchObject({ language: "sk", locale: "cs", cards: [{ slug: "houska", quantity: 1 }] });
  });

  it("starts from an empty conversation and carries it from one message to the next", async () => {
    const model = scripted({ requests: [request(1, "new", "rohlíky")], matches: [match(1, productId("rohlik"))] }, {});

    await runCase(model, plainCase(), world);

    const [first, second] = model.calls;
    const state = (call: typeof first) => JSON.parse(call.messages[1].content).state;
    expect(state(first)).toMatchObject({ next_request: 1, last_cards: [], cart: [] });
    expect(state(second)).toMatchObject({ next_request: 2, last_cards: [{ position: 1, product_id: productId("rohlik") }] });
    expect(first.messages.at(-1)).toEqual({ role: "user", content: "rohlíky" });
  });

  it("gives the engine the case's Cart with its pickup: the state has the lines and what cannot be had then", async () => {
    const model = scripted({});

    await runCase(model, byId("G36"), world);

    const { state } = JSON.parse(model.calls[0].messages[1].content);
    expect(state.cart).toEqual([{ product_id: productId("houska"), name: "Houska", quantity: 3 }]);
  });

  it("tells the model what is not available at the Cart's pickup", async () => {
    const model = scripted({});

    await runCase(model, byId("G48"), world);

    const { state } = JSON.parse(model.calls[0].messages[1].content);
    expect(state.cart).toEqual([{ product_id: productId("rohlik"), name: "Rohlík", quantity: 1 }]);
    // The made-to-order cake needs days of notice, so at 10:15 today it is not available.
    expect(state.not_available).toContain(productId("dort-cokoladovy"));
    expect(state.not_available).not.toContain(productId("rohlik"));
  });

  it("starts the Customer without a Cart when the case has none", async () => {
    const model = scripted({});

    await runCase(model, byId("G38"), world);

    const { state } = JSON.parse(model.calls[0].messages[1].content);
    expect(state).toMatchObject({ cart: [], not_available: [] });
  });

  it("turns an 'unavailable' notice into plain data that the criteria of G48 accept", async () => {
    const model = scripted({ requests: [request(1, "new", "čokoládový dort")], matches: [match(1, productId("dort-cokoladovy"))] });

    const run = await runCase(model, byId("G48"), world);

    expect(run.answers[0].notices).toEqual([{ kind: "unavailable", slug: "dort-cokoladovy", next: expect.objectContaining({ date: expect.any(String), time: expect.any(String) }) }]);
    expect(run.answers[0].cards).toEqual([]);
    expect(scoreCase(byId("G48"), { ...run, calls: 1, inputTokens: 0, outputTokens: 0, latencyMs: 0 }).passed).toBe(true);
  });

  it("turns the other notices and a question into plain data", async () => {
    const model = scripted({ requests: [request(1, "new", "sushi")], matches: [], language: "cs" });

    const run = await runCase(model, byId("G38"), world);

    expect(run.answers[0].notices).toEqual([{ kind: "not_found", phrase: "sushi" }]);
  });

  it("refuses a pickup that is not bookable, before it asks the model anything", async () => {
    const model = scripted({});
    const stale = plainCase({ cart: { lines: [{ slug: "rohlik", quantity: 1 }], pickup: { date: "2026-12-01", time: "09:00" } } });

    await expect(runCase(model, stale, world)).rejects.toThrow(/not bookable/);
    expect(model.calls).toHaveLength(0);
  });

  it("refuses a Cart with a Product that is not in the catalog", async () => {
    const bad = plainCase({ cart: { lines: [{ slug: "pizza", quantity: 1 }], pickup: { date: "2026-12-02", time: "10:00" } } });

    await expect(runCase(scripted({}), bad, world)).rejects.toThrow(/pizza/);
  });
});

describe("a case that goes wrong", () => {
  it("fails with a timeout when a message takes longer than the limit, and keeps the earlier answers", async () => {
    let calls = 0;
    const slow: Model = {
      generate: (call) => {
        calls += 1;
        return calls === 1 ? scripted({}).generate(call) : new Promise(() => {});
      },
    };

    const run = await runCase(slow, plainCase(), world, { ...noPause, timeoutMs: 30 });

    expect(run.error).toBe("timeout");
    expect(run.answers).toHaveLength(1);
  });

  it("fails on an overloaded turn, and goes no further", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const model = scripted(new Error("down"), {});

    const run = await runCase(model, plainCase(), world);

    expect(run.error).toBe("other");
    expect(run.answers).toHaveLength(1);
    expect(run.answers[0]).toMatchObject({ kind: "overloaded", cards: [] });
    expect(model.calls).toHaveLength(1);
    expect(scoreCase(plainCase(), { ...run, calls: 1, inputTokens: 0, outputTokens: 0, latencyMs: 0 }).passed).toBe(false);
  });

  it("calls an HTTP 429 rate-limited, looking through the SDK's wrapper", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const limited = Object.assign(new Error("retries failed"), { lastError: Object.assign(new Error("limit"), { statusCode: 429 }) });

    const run = await runCase(scripted(limited), plainCase(), world);

    expect(run.error).toBe("rate_limited");
  });

  it("calls the SDK's timeout a timeout", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const timeout = Object.assign(new Error("The operation timed out"), { name: "TimeoutError" });

    expect((await runCase(scripted(timeout), plainCase(), world)).error).toBe("timeout");
  });

  it.each([401, 403])("stops the whole run on an HTTP %i, because nothing else can work", async (statusCode) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = Object.assign(new Error("no"), { statusCode });

    await expect(runCase(scripted(refused), plainCase(), world)).rejects.toBeInstanceOf(GatewayRefused);
  });

  it("waits before every message with the pause it is given", async () => {
    const pause = vi.fn(async () => {});

    await runCase(scripted({}, {}), plainCase(), world, { pause });

    expect(pause).toHaveBeenCalledTimes(2);
  });

  it("keeps a model with no answer for the call as an error of its own, not a crash", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const run = await runCase(createFakeModel({}), plainCase(), world);

    expect(run.error).toBe("other");
  });
});

describe("the facts the cases rely on, on the seeded demo at the fixed instant", () => {
  const lines = (slug: string, quantity = 1) => [{ productId: productId(slug), quantity }];

  it("has a bookable pickup for every case with a Cart", () => {
    const withCart = EVAL_CASES.filter((c) => c.cart);
    expect(withCart.length).toBeGreaterThan(0);
    for (const { id, cart } of withCart) expect(isBookable(world.availability, cart!.pickup), id).toBe(true);
  });

  it("G48: a Čokoládový dort does not fit at 10:15 on 1 December, and fits later", () => {
    const pickup = byId("G48").cart!.pickup;

    expect(fitsAt(world.availability, lines("dort-cokoladovy"), pickup)).toBe(false);
    const next = earliestPickup(world.availability, lines("dort-cokoladovy"), pickup);
    expect(next).not.toBeNull();
    expect(`${next!.date} ${next!.time}` > `${pickup.date} ${pickup.time}`).toBe(true);
    expect(fitsAt(world.availability, lines("dort-cokoladovy"), next!)).toBe(true);
  });

  it("G49: an Ořechový chléb does not fit at 9:00 on Monday 7 December, and its next pickup is on Tuesday 8 December", () => {
    const pickup = byId("G49").cart!.pickup;

    expect(pickup).toEqual({ date: "2026-12-07", time: "09:00" });
    expect(fitsAt(world.availability, lines("orechovy-chleb"), pickup)).toBe(false);
    expect(earliestPickup(world.availability, lines("orechovy-chleb"), pickup)?.date).toBe("2026-12-08");
  });

  it("G49 end to end: the notice names the Product and the next pickup, so the case passes", async () => {
    const model = scripted({ requests: [request(1, "new", "ořechový chléb")], matches: [match(1, productId("orechovy-chleb"))] });

    const run = await runCase(model, byId("G49"), world);

    expect(run.answers[0].notices).toMatchObject([{ kind: "unavailable", slug: "orechovy-chleb", next: { date: "2026-12-08" } }]);
    expect(scoreCase(byId("G49"), { ...run, calls: 1, inputTokens: 0, outputTokens: 0, latencyMs: 0 }).requiredFailed).toEqual([]);
  });
});
