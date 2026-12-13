import { describe, expect, it } from "vitest";
import { formatMarkdown, scoreCase, summarize, type EvalRow } from "./score";

const card = (slug: string, phrase: string) => ({ slug, phrase });
const answer = (cards: { slug: string; phrase: string }[], notices: { kind: string }[] = []) => ({
  kind: "answer" as const,
  cards,
  notices,
});

describe("scoreCase", () => {
  it("is a top-1 hit when the first card of a phrase is acceptable", () => {
    const turn = answer([card("makovy-kolac", "koláč s mákem"), card("tvarohovy-kolac", "koláč s mákem")]);
    expect(scoreCase([{ slugs: ["makovy-kolac"] }], turn)).toEqual([{ top1: true, top4: true }]);
  });

  it("is a top-4 hit only when an acceptable Product is among the first four cards of the phrase", () => {
    const cards = ["rohlik", "houska", "zemle", "kaiserka", "makovy-kolac"].map((slug) => card(slug, "buchta"));
    expect(scoreCase([{ slugs: ["kaiserka"] }], answer(cards))).toEqual([{ top1: false, top4: true }]);
    expect(scoreCase([{ slugs: ["makovy-kolac"] }], answer(cards))).toEqual([{ top1: false, top4: false }]);
  });

  it("groups cards by phrase in order of first appearance and scores every expected request on its own", () => {
    const turn = answer([
      card("rohlik", "rohlíky"),
      card("houska", "housky"),
      card("zemle", "rohlíky"), // a later card of the first phrase, not a best match
      card("makovy-kolac", "koláč"),
    ]);
    const scores = scoreCase([{ slugs: ["rohlik"] }, { slugs: ["houska"] }, { slugs: ["zemle"] }, { slugs: ["babovka"] }], turn);
    expect(scores).toEqual([
      { top1: true, top4: true },
      { top1: true, top4: true },
      { top1: false, top4: true },
      { top1: false, top4: false },
    ]);
  });

  it("accepts any of the slugs of an expected request, in any group", () => {
    const turn = answer([card("selsky-chleb", "chléb")]);
    expect(scoreCase([{ slugs: ["zitny-chleb", "selsky-chleb"] }], turn)).toEqual([{ top1: true, top4: true }]);
  });

  it("scores a not-baked request as a hit only when a not_found notice came", () => {
    expect(scoreCase([{ notBaked: true }], answer([], [{ kind: "not_found" }]))).toEqual([{ top1: true, top4: true }]);
    expect(scoreCase([{ notBaked: true }], answer([card("rohlik", "sushi")]))).toEqual([{ top1: false, top4: false }]);
    expect(scoreCase([{ notBaked: true }], answer([], [{ kind: "no_more" }]))).toEqual([{ top1: false, top4: false }]);
  });

  it("misses everything when the model was overloaded", () => {
    const turn = { kind: "overloaded" as const, cards: [], notices: [] };
    expect(scoreCase([{ slugs: ["rohlik"] }, { notBaked: true }], turn)).toEqual([
      { top1: false, top4: false },
      { top1: false, top4: false },
    ]);
  });
});

const row = (over: Partial<EvalRow>): EvalRow => ({
  caseId: "case-1",
  model: "openai/gpt-4.1-mini",
  language: "cs",
  hits: [{ top1: true, top4: true }],
  calls: 1,
  latencyMs: 1000,
  inputTokens: 1_000_000,
  outputTokens: 0,
  failure: null,
  ...over,
});

describe("summarize", () => {
  const rows: EvalRow[] = [
    row({ hits: [{ top1: true, top4: true }, { top1: false, top4: true }], latencyMs: 1000, inputTokens: 1_000_000, outputTokens: 500_000 }),
    row({ hits: [{ top1: false, top4: false }], latencyMs: 3000, inputTokens: 0, outputTokens: 0, failure: "other" }),
    row({ hits: [{ top1: false, top4: false }], calls: 1, latencyMs: 0, inputTokens: null, outputTokens: null, failure: "rate_limited" }),
    row({ language: "vi", hits: [{ top1: true, top4: true }], latencyMs: 500, inputTokens: 1_000_000, outputTokens: 0 }),
    row({ model: "someone/unpriced", hits: [{ top1: true, top4: false }], latencyMs: 700 }),
    row({ model: "someone/refiner", hits: [{ top1: true, top4: true }], calls: 3, latencyMs: 3000 }),
  ];
  const summary = summarize(rows);

  it("lists the models in order of first appearance and the languages in the set's order", () => {
    expect(summary.map((m) => m.model)).toEqual(["openai/gpt-4.1-mini", "someone/unpriced", "someone/refiner"]);
    expect(summary[0].byLanguage.map((l) => l.language)).toEqual(["cs", "vi"]);
  });

  it("gives top-1 and top-4 over all cases, rate-limited and other failures counted apart", () => {
    const cs = summary[0].byLanguage[0];
    expect(cs).toMatchObject({ language: "cs", cases: 3, requests: 4, failed: 1, rateLimited: 1 });
    expect(cs.top1).toBeCloseTo(25, 5);
    expect(cs.top4).toBeCloseTo(50, 5);
    expect(summary[0].overall).toMatchObject({ cases: 4, requests: 5, failed: 1, rateLimited: 1 });
    expect(summary[0].overall.top1).toBeCloseTo(40, 5);
    expect(summary[0].overall.top4).toBeCloseTo(60, 5);
  });

  it("averages the latency per model call, not per case", () => {
    // 1000 + 3000 + 0 + 500 ms over 4 calls.
    expect(summary[0].overall.avgLatencyMs).toBe(1125);
    // One case of three calls, 3000 ms: 1000 ms a call.
    expect(summary[2].overall.avgLatencyMs).toBe(1000);
  });

  it("estimates the cost at list prices, and says null for a model with none", () => {
    // 2 000 000 in at 0.40 and 500 000 out at 1.60; a call that gave no tokens counts as none.
    expect(summary[0].overall.costUsd).toBeCloseTo(1.6, 8);
    expect(summary[0].byLanguage[0].costUsd).toBeCloseTo(0.4 + 0.8, 8);
    expect(summary[1].overall.costUsd).toBeNull();
  });
});

describe("formatMarkdown", () => {
  it("renders a table per model with a row per language and one for all", () => {
    const text = formatMarkdown(
      summarize([
        row({ hits: [{ top1: true, top4: true }, { top1: false, top4: true }], latencyMs: 1234, inputTokens: 1_000_000, outputTokens: 0 }),
        row({ model: "someone/unpriced", language: "en", hits: [{ top1: false, top4: false }], failure: "other" }),
        row({ model: "someone/unpriced", language: "en", hits: [{ top1: false, top4: false }], failure: "rate_limited" }),
      ]),
    );
    expect(text).toContain("## openai/gpt-4.1-mini");
    expect(text).toContain("| Language | Cases | Top-1 | Top-4 | Avg latency per call | Est. cost | Rate-limited | Failed |");
    expect(text).toContain("| cs | 1 | 50.0 % | 100.0 % | 1234 ms | $0.4000 | 0 | 0 |");
    expect(text).toContain("| all | 1 | 50.0 % | 100.0 % | 1234 ms | $0.4000 | 0 | 0 |");
    expect(text).toContain("| en | 2 | 0.0 % | 0.0 % | 1000 ms | — | 1 | 1 |");
    expect(text).toContain("## someone/unpriced");
  });
});
