import { describe, expect, it } from "vitest";
import { DEMO_CATALOG } from "@/db/demo-data";
import { EVAL_CASES, EVAL_KINDS, EVAL_LANGUAGES } from "./cases";

const SLUGS = new Set(DEMO_CATALOG.flatMap((category) => category.products.map((product) => product.slug)));

describe("the eval set", () => {
  it("has about 40 cases with ids of their own", () => {
    expect(EVAL_CASES.length).toBeGreaterThanOrEqual(35);
    expect(EVAL_CASES.length).toBeLessThanOrEqual(45);
    expect(new Set(EVAL_CASES.map((c) => c.id)).size).toBe(EVAL_CASES.length);
  });

  it("covers every language and every kind, with most cases in Czech", () => {
    for (const language of EVAL_LANGUAGES) expect(EVAL_CASES.some((c) => c.language === language), language).toBe(true);
    for (const kind of EVAL_KINDS) expect(EVAL_CASES.some((c) => c.kind === kind), kind).toBe(true);
    const czech = EVAL_CASES.filter((c) => c.language === "cs").length;
    expect(czech).toBeGreaterThan(EVAL_CASES.length / 3);
  });

  it("has mixed cases for Czech with English, and for Czech with Slovak, Ukrainian, Russian and Vietnamese", () => {
    const mixed = new Set(EVAL_CASES.filter((c) => c.kind === "mixed").map((c) => c.language));
    for (const language of ["sk", "uk", "ru", "vi", "cs"] as const) expect(mixed.has(language), language).toBe(true);
  });

  it("accepts every roll of the demo catalog for 'rolls' and the multigrain bread for a sunflower bread", () => {
    const byId = (id: string) => EVAL_CASES.find((c) => c.id === id)!;
    const slugsOf = (id: string, at = 0) => ("slugs" in byId(id).expected[at] ? (byId(id).expected[at] as { slugs: string[] }).slugs : []);
    expect(slugsOf("en-multi-rolls")).toEqual(expect.arrayContaining(["rohlik", "houska", "zemle", "kaiserka"]));
    for (const id of ["uk-odd-hlib", "vi-typo-hat", "cs-refine-chleb"]) {
      expect(slugsOf(id), id).toEqual(expect.arrayContaining(["slunecnicovy-chleb", "vicezrnny-chleb"]));
    }
  });

  it("expects only Products of the demo catalog", () => {
    for (const evalCase of EVAL_CASES) {
      for (const expected of evalCase.expected) {
        if ("slugs" in expected) {
          expect(expected.slugs.length, evalCase.id).toBeGreaterThan(0);
          for (const slug of expected.slugs) expect(SLUGS.has(slug), `${evalCase.id}: ${slug}`).toBe(true);
        }
      }
    }
  });

  it("has a message and an expectation in every case, and a refinement has several messages", () => {
    for (const evalCase of EVAL_CASES) {
      expect(evalCase.messages.length, evalCase.id).toBeGreaterThanOrEqual(1);
      expect(evalCase.messages.every((m) => m.trim() !== ""), evalCase.id).toBe(true);
      expect(evalCase.expected.length, evalCase.id).toBeGreaterThanOrEqual(1);
      if (evalCase.kind === "refinement") expect(evalCase.messages.length, evalCase.id).toBeGreaterThan(1);
      if (evalCase.kind === "not_baked") expect(evalCase.expected, evalCase.id).toEqual([{ notBaked: true }]);
      if (evalCase.kind === "multi") expect(evalCase.expected.length, evalCase.id).toBeGreaterThan(1);
    }
  });
});
