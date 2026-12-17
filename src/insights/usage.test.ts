import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/db/client";
import { modelCalls } from "@/db/schema";
import { resetClock, setNow } from "@/lib/clock";
import { aiUsage, estimateCostUsd, recordModelCall, summarizeUsage, type CallRow } from "./usage";

const db = getDb();

const call = (at: string, more: Partial<CallRow> = {}): CallRow => ({
  at: new Date(at),
  model: "openai/gpt-4.1-mini",
  inputTokens: 1000,
  outputTokens: 500,
  latencyMs: 800,
  outcome: "ok",
  ...more,
});

describe("the estimated cost", () => {
  it("is the list price of the model per million tokens", () => {
    // gpt-4.1-mini: 0.40 in, 1.60 out. 2 000 000 in = 0.80, 1 000 000 out = 1.60.
    expect(estimateCostUsd("openai/gpt-4.1-mini", 2_000_000, 1_000_000)).toBeCloseTo(2.4, 10);
    expect(estimateCostUsd("openai/gpt-4.1-nano", 1_000_000, 1_000_000)).toBeCloseTo(0.5, 10);
    expect(estimateCostUsd("openai/gpt-4o-mini", 1_000_000, 1_000_000)).toBeCloseTo(0.75, 10);
  });

  it("has the list prices of the models of the eval set", () => {
    expect(estimateCostUsd("google/gemini-2.5-flash-lite", 1_000_000, 1_000_000)).toBeCloseTo(0.5, 10);
    expect(estimateCostUsd("alibaba/qwen3.7-flash", 1_000_000, 1_000_000)).toBeCloseTo(0.16, 10);
  });

  it("is 0 for the fake model, and unknown for a model with no price", () => {
    expect(estimateCostUsd("fake", 5000, 5000)).toBe(0);
    expect(estimateCostUsd("someone/new-model", 5000, 5000)).toBeNull();
  });
});

describe("the usage summary", () => {
  it("counts calls and failures, sums tokens and averages the latency, per day and model", () => {
    const { days } = summarizeUsage([
      call("2026-12-01T10:00:00Z", { latencyMs: 600 }),
      call("2026-12-01T11:00:00Z", { latencyMs: 1000, inputTokens: 2000, outputTokens: 100 }),
      call("2026-12-01T12:00:00Z", { outcome: "failed", inputTokens: null, outputTokens: null, latencyMs: 200 }),
    ]);

    expect(days).toEqual([
      {
        date: "2026-12-01",
        model: "openai/gpt-4.1-mini",
        calls: 3,
        failed: 1,
        inputTokens: 3000,
        outputTokens: 600,
        avgLatencyMs: 600,
        costUsd: expect.closeTo(0.00216, 8),
      },
    ]);
  });

  it("splits the days at midnight in Prague, not in UTC", () => {
    // 22:59 UTC on 1 Dec is 23:59 in Prague (UTC+1): 1 Dec. 23:00 UTC is 00:00 on 2 Dec.
    const { days } = summarizeUsage([call("2026-12-01T22:59:00Z"), call("2026-12-01T23:00:00Z")]);

    expect(days.map((d) => [d.date, d.calls])).toEqual([
      ["2026-12-02", 1],
      ["2026-12-01", 1],
    ]);
  });

  it("splits the days at midnight in Prague in summer time too (UTC+2)", () => {
    const { days } = summarizeUsage([call("2026-07-01T21:59:00Z"), call("2026-07-01T22:00:00Z")]);
    expect(days.map((d) => d.date)).toEqual(["2026-07-02", "2026-07-01"]);
  });

  it("has a row for each model of a day, newest day first", () => {
    const { days } = summarizeUsage([
      call("2026-11-30T10:00:00Z"),
      call("2026-12-01T10:00:00Z"),
      call("2026-12-01T10:00:00Z", { model: "openai/gpt-4.1-nano" }),
    ]);

    expect(days.map((d) => [d.date, d.model])).toEqual([
      ["2026-12-01", "openai/gpt-4.1-mini"],
      ["2026-12-01", "openai/gpt-4.1-nano"],
      ["2026-11-30", "openai/gpt-4.1-mini"],
    ]);
  });

  it("puts interleaved calls of several days and models into the right group, in a fixed order", () => {
    const mini = "openai/gpt-4.1-mini";
    const nano = "openai/gpt-4.1-nano";
    const { days, models } = summarizeUsage([
      call("2026-12-01T10:00:00Z", { latencyMs: 100 }),
      call("2026-12-02T10:00:00Z", { model: nano, latencyMs: 200 }),
      call("2026-12-02T10:00:00Z", { latencyMs: 300 }),
      call("2026-12-01T11:00:00Z", { model: nano, latencyMs: 400 }),
      call("2026-12-01T12:00:00Z", { latencyMs: 500 }),
      call("2026-12-02T11:00:00Z", { model: nano, latencyMs: 600 }),
    ]);

    expect(days.map((d) => [d.date, d.model, d.calls, d.avgLatencyMs])).toEqual([
      ["2026-12-02", mini, 1, 300],
      ["2026-12-02", nano, 2, 400],
      ["2026-12-01", mini, 2, 300],
      ["2026-12-01", nano, 1, 400],
    ]);
    // Equal counts (3 and 3): by model name.
    expect(models.map((m) => [m.model, m.calls])).toEqual([
      [mini, 3],
      [nano, 3],
    ]);
  });

  it("totals each model over the period, and everything together", () => {
    const { models, total } = summarizeUsage([
      call("2026-11-30T10:00:00Z", { inputTokens: 1_000_000, outputTokens: 0 }),
      call("2026-12-01T10:00:00Z", { inputTokens: 1_000_000, outputTokens: 1_000_000, outcome: "failed" }),
      call("2026-12-01T10:00:00Z", { model: "fake", inputTokens: 40, outputTokens: 10, latencyMs: 0 }),
    ]);

    expect(models.map((m) => [m.model, m.calls, m.failed, m.inputTokens, m.outputTokens, m.costUsd])).toEqual([
      ["openai/gpt-4.1-mini", 2, 1, 2_000_000, 1_000_000, expect.closeTo(2.4, 8)],
      ["fake", 1, 0, 40, 10, 0],
    ]);
    expect(total).toMatchObject({ calls: 3, failed: 1, inputTokens: 2_000_040, outputTokens: 1_000_010 });
    expect(total.costUsd).toBeCloseTo(2.4, 10);
    expect(total.avgLatencyMs).toBe(533);
  });

  it("counts null tokens as 0 and gives a model with no price a cost of null, also in the total", () => {
    const { days, total } = summarizeUsage([
      call("2026-12-01T10:00:00Z", { inputTokens: null, outputTokens: null }),
      call("2026-12-01T10:00:00Z", { model: "someone/new-model" }),
    ]);

    expect(days.find((d) => d.model === "openai/gpt-4.1-mini")).toMatchObject({ inputTokens: 0, outputTokens: 0, costUsd: 0 });
    expect(days.find((d) => d.model === "someone/new-model")).toMatchObject({ inputTokens: 1000, costUsd: null });
    expect(total.costUsd).toBeNull();
  });

  it("is all zeros for no calls", () => {
    expect(summarizeUsage([])).toEqual({
      days: [],
      models: [],
      total: { calls: 0, failed: 0, inputTokens: 0, outputTokens: 0, avgLatencyMs: 0, costUsd: 0 },
    });
  });
});

describe("storing and reading the model calls", () => {
  beforeEach(async () => {
    setNow("2026-12-01T10:00:00+01:00");
    await db.delete(modelCalls);
  });
  afterEach(resetClock);

  it("stores a call at the time of now", async () => {
    await recordModelCall(db, { name: "assistant_answer", model: "fake", inputTokens: 12, outputTokens: null, latencyMs: 7, outcome: "failed" });

    const [stored] = await db.select().from(modelCalls);
    expect(stored).toMatchObject({
      at: new Date("2026-12-01T09:00:00Z"),
      name: "assistant_answer",
      model: "fake",
      inputTokens: 12,
      outputTokens: null,
      latencyMs: 7,
      outcome: "failed",
    });
  });

  it("reads the last 30 Prague days, today included", async () => {
    await db.insert(modelCalls).values([
      { ...call("2026-12-01T08:00:00Z"), name: "assistant_answer" },
      { ...call("2026-11-02T00:00:00Z"), name: "assistant_answer" }, // 2 Nov in Prague: day 30 back from 1 Dec, in
      { ...call("2026-11-01T22:00:00Z"), name: "assistant_answer" }, // 1 Nov 23:00 in Prague: out
      { ...call("2026-11-01T08:00:00Z"), name: "product_texts" }, // out
    ]);

    const usage = await aiUsage(db, { days: 30 });

    expect(usage.days.map((d) => [d.date, d.calls])).toEqual([
      ["2026-12-01", 1],
      ["2026-11-02", 1],
    ]);
    expect(usage.total.calls).toBe(2);
  });
});
