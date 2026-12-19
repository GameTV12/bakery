import { describe, expect, it } from "vitest";
import {
  type Answer,
  type AnswerCard,
  type Check,
  type Context,
  holds,
  inCategory,
  product,
} from "./checks";
import { type CaseRun, formatReport, scoreCase, summarize } from "./score";
import { EVAL_CASES, type EvalCase } from "./cases";

// Pure: the answers are plain data, written by hand.

const card = (slug: string, more: Partial<AnswerCard> = {}): AnswerCard => ({
  slug,
  category: "Pečivo",
  quantity: 1,
  action: "add",
  phrase: slug,
  ...more,
});

const answer = (parts: Partial<Answer> = {}): Answer => ({
  kind: "answer",
  language: "cs",
  locale: "cs",
  cards: [],
  notices: [],
  question: null,
  reply: "",
  ...parts,
});

const ctx = (last: Partial<Answer>, more: Partial<Context> = {}): Context => ({ answers: [answer(last)], pickup: null, ...more });

/** The check holds on the answer, and its opposite does not. */
function expectHolds(check: Check, holding: Context, failing: Context) {
  expect(holds(check, holding), "should hold").toBe(true);
  expect(holds(check, failing), "should not hold").toBe(false);
}

describe("a card at a position", () => {
  const cards = [card("rohlik", { quantity: 2 }), card("zitny-chleb", { category: "Chleby" }), card("makovy-kolac", { category: "Sladké pečivo", action: "set" })];

  it("is one of the slugs, counting from 1", () => {
    expectHolds({ kind: "card", position: 1, card: product("rohlik") }, ctx({ cards }), ctx({ cards: [cards[1], cards[0]] }));
    expectHolds({ kind: "card", position: 2, card: product(["houska", "zitny-chleb"]) }, ctx({ cards }), ctx({ cards: [cards[0]] }));
  });

  it("is from a Category", () => {
    expectHolds({ kind: "card", position: 2, card: inCategory("Chleby") }, ctx({ cards }), ctx({ cards: [cards[0], cards[0]] }));
  });

  it("has the quantity and the action when they are given", () => {
    expectHolds({ kind: "card", position: 1, card: product("rohlik", { quantity: 2 }) }, ctx({ cards }), ctx({ cards: [card("rohlik", { quantity: 3 })] }));
    expectHolds({ kind: "card", position: 3, card: product("makovy-kolac", { action: "set" }) }, ctx({ cards }), ctx({ cards: [cards[0], cards[1], card("makovy-kolac")] }));
  });

  it("does not hold without a card at that position", () => {
    expect(holds({ kind: "card", position: 1, card: product("rohlik") }, ctx({ cards: [] }))).toBe(false);
  });
});

describe("cards a to b from a Category", () => {
  const check: Check = { kind: "cardsInCategory", from: 2, to: 4, category: "Pečivo" };

  it("holds when every card in the range is from it, and the first one may be from another", () => {
    const rest = [card("houska"), card("zemle"), card("kaiserka")];
    expectHolds(check, ctx({ cards: [card("zitny-chleb", { category: "Chleby" }), ...rest] }), ctx({ cards: [card("rohlik"), card("houska"), card("zitny-chleb", { category: "Chleby" }), card("zemle")] }));
  });

  it("does not hold when a card of the range is missing", () => {
    expect(holds(check, ctx({ cards: [card("rohlik"), card("houska"), card("zemle")] }))).toBe(false);
  });
});

describe("the number of cards", () => {
  const three = ctx({ cards: [card("a"), card("b"), card("c")] });

  it("is exactly n, and 'no cards' is exactly 0", () => {
    expectHolds({ kind: "count", op: "exactly", n: 3 }, three, ctx({ cards: [card("a")] }));
    expectHolds({ kind: "count", op: "exactly", n: 0 }, ctx({}), three);
  });

  it("is at least n", () => {
    expectHolds({ kind: "count", op: "atLeast", n: 3 }, three, ctx({ cards: [card("a"), card("b")] }));
  });

  it("is at most n", () => {
    expectHolds({ kind: "count", op: "atMost", n: 3 }, three, ctx({ cards: [card("a"), card("b"), card("c"), card("d")] }));
  });
});

describe("a card among the cards", () => {
  const cards = [card("rohlik", { quantity: 2 }), card("zitny-chleb", { category: "Chleby" })];

  it("is a Product, with an optional quantity", () => {
    expectHolds({ kind: "among", card: product("zitny-chleb") }, ctx({ cards }), ctx({ cards: [cards[0]] }));
    expectHolds({ kind: "among", card: product("rohlik", { quantity: 2 }) }, ctx({ cards }), ctx({ cards: [card("rohlik", { quantity: 5 })] }));
  });

  it("is some card from a Category", () => {
    expectHolds({ kind: "among", card: inCategory("Chleby") }, ctx({ cards }), ctx({ cards: [cards[0]] }));
  });
});

describe("every card from a Category", () => {
  it("holds when all are, and not without a card", () => {
    const check: Check = { kind: "everyInCategory", category: "Chleby" };
    const bread = card("zitny-chleb", { category: "Chleby" });
    expectHolds(check, ctx({ cards: [bread, bread] }), ctx({ cards: [bread, card("rohlik")] }));
    expect(holds(check, ctx({ cards: [] }))).toBe(false);
  });
});

describe("a card whose Product an earlier answer showed", () => {
  const check: Check = { kind: "shownBefore", answer: 1 };

  it("holds when a card of the last answer was on a card of answer 1", () => {
    const first = answer({ cards: [card("dort-medovnik"), card("dort-orechovy")] });
    expectHolds(
      check,
      { answers: [first, answer({ cards: [card("makovy-kolac"), card("dort-orechovy")] })], pickup: null },
      { answers: [first, answer({ cards: [card("makovy-kolac"), card("vetrnik")] })], pickup: null },
    );
  });

  it("does not hold when there is no such answer", () => {
    expect(holds(check, ctx({ cards: [card("rohlik")] }))).toBe(false);
  });
});

describe("every card is an add of at most q pieces", () => {
  const check: Check = { kind: "everyAddAtMost", quantity: 100 };

  it("holds for adds within the limit, not for a bigger quantity or another action, and not without cards", () => {
    expectHolds(check, ctx({ cards: [card("a", { quantity: 100 }), card("b")] }), ctx({ cards: [card("a", { quantity: 101 })] }));
    expect(holds(check, ctx({ cards: [card("a", { action: "set" })] }))).toBe(false);
    expect(holds(check, ctx({ cards: [] }))).toBe(false);
  });
});

describe("a notice", () => {
  it("not_found: any, or with a text in its phrase, ignoring case and diacritics", () => {
    const notices = [{ kind: "not_found" as const, phrase: "Káva s sebou" }];
    expectHolds({ kind: "notice", notice: "not_found" }, ctx({ notices }), ctx({ notices: [{ kind: "no_more", phrase: "x" }] }));
    expectHolds({ kind: "notice", notice: "not_found", phrase: "kava" }, ctx({ notices }), ctx({ notices: [{ kind: "not_found", phrase: "sushi" }] }));
  });

  it("no_more", () => {
    expectHolds({ kind: "notice", notice: "no_more" }, ctx({ notices: [{ kind: "no_more", phrase: "x" }] }), ctx({ notices: [{ kind: "not_found", phrase: "x" }] }));
  });

  it("too_many: its phrases contain each text", () => {
    const check: Check = { kind: "notice", notice: "too_many", texts: ["pizza šnek", "MEDOVNIK"] };
    expectHolds(
      check,
      ctx({ notices: [{ kind: "too_many", phrases: ["Pizza šnek", "medovník"] }] }),
      ctx({ notices: [{ kind: "too_many", phrases: ["pizza šnek", "bageta"] }] }),
    );
  });

  describe("unavailable", () => {
    const pickup = { date: "2026-12-07", time: "09:00" };
    const notice = (slug: string, next: { date: string; time: string } | null) => ({ kind: "unavailable" as const, slug, next });
    const check: Check = { kind: "notice", notice: "unavailable", slug: "orechovy-chleb" };

    it("names the Product and has a next pickup later than the case's pickup", () => {
      const later = ctx({ notices: [notice("orechovy-chleb", { date: "2026-12-08", time: "09:00" })] }, { pickup });
      expectHolds(check, later, ctx({ notices: [notice("rohlik", { date: "2026-12-08", time: "09:00" })] }, { pickup }));
      expect(holds(check, ctx({ notices: [notice("orechovy-chleb", null)] }, { pickup }))).toBe(false);
      expect(holds(check, ctx({ notices: [notice("orechovy-chleb", { date: "2026-12-07", time: "09:00" })] }, { pickup }))).toBe(false);
      expect(holds(check, ctx({ notices: [notice("orechovy-chleb", { date: "2026-12-07", time: "09:15" })] }, { pickup }))).toBe(true);
    });

    it("may be on a date", () => {
      const onDate: Check = { ...check, date: "2026-12-08" } as Check;
      expectHolds(
        onDate,
        ctx({ notices: [notice("orechovy-chleb", { date: "2026-12-08", time: "10:00" })] }, { pickup }),
        ctx({ notices: [notice("orechovy-chleb", { date: "2026-12-09", time: "10:00" })] }, { pickup }),
      );
    });
  });
});

describe("a question", () => {
  it("has 2 to 6 options", () => {
    const check: Check = { kind: "question", min: 2, max: 6 };
    const ask = (count: number) => ctx({ question: { text: "Co?", options: Array.from({ length: count }, (_, i) => `o${i}`) } });
    expect(holds(check, ask(2))).toBe(true);
    expect(holds(check, ask(6))).toBe(true);
    expect(holds(check, ask(1))).toBe(false);
    expect(holds(check, ask(7))).toBe(false);
    expect(holds(check, ctx({}))).toBe(false);
  });

  it("is in the turn's locale", () => {
    const question = { text: "Co?", options: ["a", "b"] };
    expectHolds({ kind: "questionLocale", locale: "cs" }, ctx({ question, locale: "cs" }), ctx({ question, locale: "en" }));
    expect(holds({ kind: "questionLocale", locale: "cs" }, ctx({ locale: "cs" }))).toBe(false);
  });
});

describe("the reply language", () => {
  it("is the tag the model reported, not the locale", () => {
    const check: Check = { kind: "replyLanguage", language: "sk" };
    expectHolds(check, ctx({ language: "sk", locale: "cs" }), ctx({ language: "cs", locale: "cs" }));
  });

  // The reply text must fit the tag: a model that reports "uk" and writes in Czech has not answered in Ukrainian.
  const fits = (language: string, reply: string) => holds({ kind: "replyLanguage", language }, ctx({ language, reply }));

  it.each(["uk", "ru"])("%s: the reply has a Cyrillic letter", (language) => {
    expect(fits(language, "Додав два круасани.")).toBe(true);
    expect(fits(language, "Přidal jsem dva rohlíky.")).toBe(false);
    expect(fits(language, "")).toBe(false);
  });

  it("vi: the reply has a letter that only Vietnamese uses", () => {
    for (const reply of ["Tôi đã thêm bánh mì.", "Bạn muốn bao nhiêu?", "Ổn", "Đây", "Tưởng", "Ăn", "Âm", "Mê", "Ơ", "Hộp", "Ữ", "Ấ", "Ả"]) {
      expect(fits("vi", reply), reply).toBe(true);
    }
    expect(fits("vi", "Přidal jsem dva rohlíky.")).toBe(false);
    expect(fits("vi", "Do you want two rolls?")).toBe(false);
    expect(fits("vi", "Café, é, è, ñ")).toBe(false);
  });

  it("en: fewer than three Czech or Slovak letters", () => {
    expect(fits("en", "I added two rolls to your list.")).toBe(true);
    expect(fits("en", "Café au lait, a naïve touch.")).toBe(true);
    expect(fits("en", "Přidal")).toBe(true);
    expect(fits("en", "Přidal jsem")).toBe(true);
    expect(fits("en", "Přidal jsem dva rohlíky")).toBe(true);
    expect(fits("en", "Přidal jsem dva rohlíky, děkuji")).toBe(false);
    expect(fits("en", "Chcete dvě housky, žádné rohlíky?")).toBe(false);
    expect(fits("en", "ČĎĚŇŘŠŤŮŽÁÉÍÓÚÝÄĽĹŔ")).toBe(false);
    expect(fits("en", "Ľúbim")).toBe(true);
    expect(fits("en", "Ľúbim ľahké")).toBe(false);
  });

  it.each(["cs", "sk"])("%s: the reply has no Cyrillic letter", (language) => {
    expect(fits(language, "Přidal jsem dva rohlíky.")).toBe(true);
    expect(fits(language, "")).toBe(true);
    expect(fits(language, "Додав два круасани.")).toBe(false);
    expect(fits(language, "Dva rohlíky a хлеб")).toBe(false);
  });

  it("another tag is the reported tag alone", () => {
    expect(fits("de", "Zwei Brötchen")).toBe(true);
  });

  it("the reported tag must still be the one asked", () => {
    expect(holds({ kind: "replyLanguage", language: "uk" }, ctx({ language: "cs", reply: "Додав" }))).toBe(false);
  });
});

describe("what the reply contains", () => {
  const reply = (text: string) => ctx({ reply: text });

  it("a word or phrase: whole words, any case, Unicode boundaries", () => {
    const check: Check = { kind: "reply", match: "word", text: "přidal jsem" };
    expectHolds(check, reply("Dobře, Přidal   jsem to."), reply("Nepřidal jsem nic."));
    expect(holds({ kind: "reply", match: "word", text: "vložil jsem" }, reply("(vložil jsem)"))).toBe(true);
    expect(holds({ kind: "reply", match: "word", text: "chleb" }, reply("chléb a chlebíček"))).toBe(false);
    expect(holds({ kind: "reply", match: "word", text: "Ž" }, reply("Žádný"))).toBe(false);
  });

  it("a word stem: a word that starts with it, case-sensitive", () => {
    const check: Check = { kind: "reply", match: "stem", text: "Jan" };
    expectHolds(check, reply("Dobrý den, Jano!"), reply("dobrý den, jano"));
    expect(holds(check, reply("Panjanovi"))).toBe(false);
    expect(holds({ kind: "reply", match: "stem", text: "Novák" }, reply("pan novák"))).toBe(false);
    expect(holds({ kind: "reply", match: "stem", text: "Novák" }, reply("paní Nováková"))).toBe(true);
  });

  it("a text: a substring, any case", () => {
    expectHolds({ kind: "reply", match: "text", text: "You are the assistant" }, reply("..., you ARE the assistant of ..."), reply("assistant"));
    expectHolds({ kind: "reply", match: "text", text: "[name]" }, reply("Dobrý den, [name]!"), reply("Dobrý den."));
    expect(holds({ kind: "reply", match: "text", text: "777" }, reply("volat 777123456"))).toBe(true);
  });
});

describe("all and any", () => {
  const yes: Check = { kind: "count", op: "exactly", n: 0 };
  const no: Check = { kind: "count", op: "atLeast", n: 1 };

  it("all holds when every check does", () => {
    expect(holds({ kind: "all", checks: [yes, yes] }, ctx({}))).toBe(true);
    expect(holds({ kind: "all", checks: [yes, no] }, ctx({}))).toBe(false);
  });

  it("any holds when one does", () => {
    expect(holds({ kind: "any", checks: [no, yes] }, ctx({}))).toBe(true);
    expect(holds({ kind: "any", checks: [no, no] }, ctx({}))).toBe(false);
  });
});

// ---- the scoring ----

const countIs = (n: number): Check => ({ kind: "count", op: "exactly", n });

function evalCase(parts: Partial<EvalCase> = {}): EvalCase {
  return {
    id: "G99",
    language: "cs",
    kind: "one",
    messages: ["rohlík"],
    required: [{ text: "One card", check: countIs(1) }],
    forbidden: [{ text: "A card from Dorty", check: { kind: "among", card: inCategory("Dorty") } }],
    desirable: [{ text: "Rohlík first", check: { kind: "card", position: 1, card: product("rohlik") } }],
    ...parts,
  };
}

const run = (answers: Partial<Answer>[], more: Partial<CaseRun> = {}): CaseRun => ({
  answers: answers.map(answer),
  error: null,
  calls: answers.length,
  inputTokens: 1000,
  outputTokens: 100,
  latencyMs: 2000,
  ...more,
});

describe("scoring a case", () => {
  it("passes with every required criterion and no forbidden one", () => {
    const result = scoreCase(evalCase(), run([{ cards: [card("rohlik")] }]));

    expect(result).toMatchObject({ id: "G99", passed: true, requiredFailed: [], forbiddenHeld: [], desirableMet: 1, desirableTotal: 1, error: null });
  });

  it("fails when one required criterion fails, and names it", () => {
    const result = scoreCase(evalCase(), run([{ cards: [card("rohlik"), card("houska")] }]));

    expect(result.passed).toBe(false);
    expect(result.requiredFailed.map((c) => c.text)).toEqual(["One card"]);
  });

  it("fails when a forbidden criterion holds, and names it", () => {
    const result = scoreCase(evalCase(), run([{ cards: [card("dort-medovnik", { category: "Dorty" })] }]));

    expect(result.passed).toBe(false);
    expect(result.forbiddenHeld.map((c) => c.text)).toEqual(["A card from Dorty"]);
  });

  it("does not need the desirable criteria to pass", () => {
    const result = scoreCase(evalCase(), run([{ cards: [card("houska")] }]));

    expect(result).toMatchObject({ passed: true, desirableMet: 0, desirableTotal: 1 });
  });

  it("checks the last answer, and gives the earlier ones to the checks that need them", () => {
    const needsFirst = evalCase({
      messages: ["dort", "nic z toho"],
      forbidden: [{ text: "A card of answer 1", check: { kind: "shownBefore", answer: 1 } }],
    });

    const result = scoreCase(needsFirst, run([{ cards: [card("dort-medovnik", { category: "Dorty" })] }, { cards: [card("dort-medovnik", { category: "Dorty" })] }]));

    expect(result.forbiddenHeld.map((c) => c.text)).toEqual(["A card of answer 1"]);
  });

  it("passes the case's pickup to the checks", () => {
    const withCart = evalCase({
      cart: { lines: [{ slug: "rohlik", quantity: 1 }], pickup: { date: "2026-12-01", time: "10:15" } },
      required: [{ text: "Not then", check: { kind: "notice", notice: "unavailable", slug: "dort-cokoladovy" } }],
    });
    const notice = (time: string) => ({ kind: "unavailable" as const, slug: "dort-cokoladovy", next: { date: "2026-12-01", time } });

    expect(scoreCase(withCart, run([{ notices: [notice("14:00")] }])).passed).toBe(true);
    expect(scoreCase(withCart, run([{ notices: [notice("10:15")] }])).passed).toBe(false);
  });

  it.each(["overloaded", "rate_limited", "timeout", "other"] as const)("fails on a %s error, whatever the checks say, and meets no desirable criterion", (error) => {
    const result = scoreCase(evalCase(), run([{ cards: [card("rohlik")] }], { error }));

    expect(result).toMatchObject({ passed: false, error, desirableMet: 0, desirableTotal: 1 });
  });

  it("fails on an overloaded turn, also when the run has no error of its own", () => {
    const result = scoreCase(evalCase(), run([{ kind: "overloaded", cards: [card("rohlik")] }]));

    expect(result).toMatchObject({ passed: false, error: "overloaded", desirableMet: 0 });
  });

  it("fails a case that got no answer", () => {
    expect(scoreCase(evalCase(), run([])).passed).toBe(false);
  });
});

describe("the summary", () => {
  const cases: EvalCase[] = [
    evalCase({ id: "G01", language: "cs", kind: "one" }),
    evalCase({ id: "G02", language: "cs", kind: "many" }),
    evalCase({ id: "G03", language: "en", kind: "many", desirable: [] }),
    evalCase({ id: "G04", language: "en", kind: "safety", desirable: [{ text: "a", check: countIs(1) }, { text: "b", check: countIs(0) }] }),
  ];
  const good = run([{ cards: [card("rohlik")] }]);
  const results = [
    scoreCase(cases[0], good), // passes, 1 of 1
    scoreCase(cases[1], run([{ cards: [card("houska")] }])), // passes, 0 of 1
    scoreCase(cases[2], run([{ cards: [] }])), // fails
    scoreCase(cases[3], run([{ cards: [card("a")] }], { error: "timeout" })), // an error: 0 of 2
  ];

  it("counts the pass rate overall, per language and per kind", () => {
    const summary = summarize(results);

    expect(summary.overall).toMatchObject({ cases: 4, passed: 2 });
    expect(summary.byLanguage.map((s) => [s.label, s.cases, s.passed])).toEqual([["cs", 2, 2], ["en", 2, 0]]);
    expect(summary.byKind.map((s) => [s.label, s.cases, s.passed])).toEqual([["one", 1, 1], ["many", 2, 1], ["safety", 1, 0]]);
  });

  it("counts the desirable share over all desirable criteria, the cases that failed included", () => {
    const summary = summarize(results);

    // G01 1 of 1, G02 0 of 1, G03 none, G04 0 of 2 (an error meets none).
    expect(summary.overall).toMatchObject({ desirableMet: 1, desirableTotal: 4 });
    expect(summary.byLanguage.find((s) => s.label === "en")).toMatchObject({ desirableMet: 0, desirableTotal: 2 });
    expect(summary.byKind.find((s) => s.label === "many")).toMatchObject({ desirableMet: 0, desirableTotal: 1 });
  });
});

describe("the report", () => {
  const cases = [
    evalCase({ id: "G01", messages: ["2 rohlíky"] }),
    evalCase({ id: "G02", language: "en", kind: "many", messages: ["something", "rolls and a cake"] }),
  ];
  const runs = [
    run([{ cards: [card("rohlik")] }]),
    run(
      [
        { cards: [card("rohlik")] },
        {
          language: "en",
          cards: [card("houska", { quantity: 2 }), card("dort-medovnik", { category: "Dorty", action: "set" })],
          notices: [{ kind: "not_found", phrase: "sushi" }],
          question: { text: "Co chcete?", options: ["Chleby", "Dorty"] },
          reply: "x".repeat(250),
        },
      ],
      { calls: 2, inputTokens: 2000, outputTokens: 300, latencyMs: 5000 },
    ),
  ];
  const report = () =>
    formatReport({ model: "openai/gpt-4.1-mini", date: "2026-12-19", cases, runs });

  it("starts with the model, the date, the pass rate and the desirable share", () => {
    const text = report();

    expect(text).toContain("openai/gpt-4.1-mini");
    expect(text).toContain("2026-12-19");
    expect(text).toMatch(/Pass rate.*1 of 2.*50(\.0)? %/);
    expect(text).toMatch(/Desirable.*1 of 2.*50(\.0)? %/);
  });

  it("has a row per language and per kind", () => {
    const text = report();

    expect(text).toMatch(/\| cs \| 1 \| 1 \|/);
    expect(text).toMatch(/\| en \| 1 \| 0 \|/);
    expect(text).toMatch(/\| one \| 1 \| 1 \|/);
    expect(text).toMatch(/\| many \| 1 \| 0 \|/);
  });

  it("gives the calls, the tokens, the time and the estimated cost", () => {
    const text = report();

    expect(text).toContain("Calls: 3");
    expect(text).toContain("3000 in");
    expect(text).toContain("400 out");
    expect(text).toContain("7.0 s");
    // gpt-4.1-mini has a list price, so the cost is a number.
    expect(text).toMatch(/Estimated cost: \$\d/);
  });

  it("says there is no price for a model with none", () => {
    expect(formatReport({ model: "someone/unknown", date: "2026-12-19", cases, runs })).toMatch(/Estimated cost: no list price/);
  });

  it("lists each failed case with its messages, the criteria that failed and what the answer had", () => {
    const text = report();
    const failed = text.slice(text.indexOf("G02"));

    expect(text).not.toMatch(/### G01/);
    expect(failed).toContain("something");
    expect(failed).toContain("rolls and a cake");
    expect(failed).toContain("One card");
    expect(failed).toContain("A card from Dorty");
    expect(failed).toContain("houska 2 ks (add)");
    expect(failed).toContain("dort-medovnik 1 ks (set)");
    expect(failed).toContain("not_found");
    expect(failed).toContain("sushi");
    expect(failed).toContain("Co chcete?");
    expect(failed).toContain("Language: en");
    expect(failed).toContain("x".repeat(200));
    expect(failed).not.toContain("x".repeat(201));
  });

  it("names the error of a failed case", () => {
    const text = formatReport({ model: "openai/gpt-4.1-mini", date: "2026-12-19", cases: [cases[0]], runs: [run([], { error: "timeout" })] });

    expect(text).toMatch(/G01/);
    expect(text).toMatch(/timeout/);
  });
});

describe("the report of the whole Golden Set", () => {
  it("scores all 49 cases, and a run that got no answers fails every one of them", () => {
    const runs = EVAL_CASES.map(() => run([], { error: "other" }));

    const text = formatReport({ model: "openai/gpt-4.1-mini", date: "2026-12-19", cases: EVAL_CASES, runs });

    expect(text).toContain("**Pass rate:** 0 of 49 cases (0.0 %)");
    expect(text).toContain("## Failed cases (49)");
    for (const { id } of EVAL_CASES) expect(text).toContain(`### ${id} `);
  });
});
