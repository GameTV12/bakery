import { describe, expect, it } from "vitest";
import type { Answer } from "./checks";
import type { EvalCase } from "./cases";
import { rescoreReport, type SavedRun } from "./rescore";

// Pure: a small saved run, written by hand. No database and no model.

const answer = (parts: Partial<Answer>): Answer => ({ kind: "answer", language: "cs", locale: "cs", cards: [], notices: [], question: null, reply: "", ...parts });

const evalCase = (id: string, language: EvalCase["language"]): EvalCase => ({
  id,
  language,
  kind: "one",
  messages: ["chci chleba"],
  required: [{ text: `The reply language is ${language}.`, check: { kind: "replyLanguage", language } }],
  forbidden: [],
  desirable: [{ text: "There is a card.", check: { kind: "count", op: "atLeast", n: 1 } }],
});

const cases = [evalCase("G01", "uk"), evalCase("G02", "cs")];

const run = (caseId: string, answers: Answer[]) => ({ caseId, messages: ["chci chleba"], answers, error: null, calls: 1, inputTokens: 1000, outputTokens: 50, latencyMs: 2000 });

const saved = (runs: SavedRun["runs"]): SavedRun => ({ at: "2026-12-19T17:38:44.052Z", model: "openai/gpt-4.1-mini", runs });

describe("scoring a saved run again", () => {
  it("applies the current checks: the tag was right, the text is Czech", () => {
    const report = rescoreReport(saved([run("G01", [answer({ language: "uk", reply: "Přidal jsem chleba." })]), run("G02", [answer({ reply: "Přidal jsem chleba." })])]), cases);

    expect(report).toContain("# openai/gpt-4.1-mini, 2026-12-19");
    expect(report).toContain("**Pass rate:** 1 of 2 cases (50.0 %)");
    expect(report).toContain("### G01 · uk · one");
    expect(report).toContain("The reply language is uk.");
    expect(report).not.toContain("### G02");
  });

  it("passes the case whose reply fits the tag", () => {
    const report = rescoreReport(saved([run("G01", [answer({ language: "uk", reply: "Ось хліб." })]), run("G02", [answer({ reply: "Tady je chléb." })])]), cases);
    expect(report).toContain("**Pass rate:** 2 of 2 cases (100.0 %)");
    expect(report).toContain("None.");
  });

  it("scores the cases by their id, whatever the order of the saved runs", () => {
    const report = rescoreReport(saved([run("G02", [answer({ reply: "Tady je chléb." })]), run("G01", [answer({ language: "uk", reply: "Ось хліб." })])]), cases);
    expect(report).toContain("**Pass rate:** 2 of 2 cases (100.0 %)");
  });

  it("keeps the cost of the saved run", () => {
    const report = rescoreReport(saved([run("G01", [answer({ language: "uk", reply: "Ось" })]), run("G02", [answer({})])]), cases);
    expect(report).toContain("Calls: 2, tokens: 2000 in, 100 out, time: 4.0 s");
  });

  it("refuses a run that lacks a case", () => {
    expect(() => rescoreReport(saved([run("G01", [answer({})])]), cases)).toThrow(/G02/);
  });

  it("refuses something that is not a saved run", () => {
    expect(() => rescoreReport({ nothing: true } as unknown as SavedRun, cases)).toThrow(/saved run/);
  });
});
