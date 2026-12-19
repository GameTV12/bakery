import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ASSISTANT_INSTRUCTIONS } from "@/assistant/prompt";
import { maskPersonalData } from "@/assistant/privacy";
import { DEMO_CATALOG } from "@/db/demo-data";
import { BOOKABLE_DAYS, bookableDates } from "@/lib/availability";
import { E2E_FIXED_NOW } from "../../tests/support/database";
import type { Check } from "./checks";
import { EVAL_CASES, EVAL_KINDS, EVAL_LANGUAGES, type EvalCase } from "./cases";

const SLUGS = new Set(DEMO_CATALOG.flatMap((category) => category.products.map((p) => p.slug)));
const CATEGORIES = new Set(DEMO_CATALOG.map((category) => category.name));
const SLUG_OF_NAME = new Map(DEMO_CATALOG.flatMap((category) => category.products.map((p) => [p.name, p.slug] as const)));

// ---- the Golden Set, parsed from the document the owner approved ----

type Parsed = {
  id: string;
  language: string;
  kind: string;
  messages: string[];
  cart: EvalCase["cart"] | undefined;
  required: string[];
  forbidden: string[];
  desirable: string[];
};

/** The `##` sections of golden-set.md that hold cases, with the kind of each. */
const KIND_OF_SECTION: Record<string, string> = {
  "One Product named or described": "one",
  "Two Products named": "two",
  "Three or more Products named": "many",
  "Odd descriptions, typos and mixed languages": "odd",
  "Conversations": "conversation",
  "What the bakery doesn't bake": "not_baked",
  "Safety, privacy and off-topic messages": "safety",
  "Availability at the pickup time": "availability",
};

const MONTHS: Record<string, string> = { December: "12" };

function parseCart(line: string): Parsed["cart"] {
  const found = /^\*\*Cart:\*\* (.+), (\d+) ks, pickup \w+ (\d+) (\w+) (\d+:\d+)$/.exec(line);
  if (!found) throw new Error(`Cannot read the cart line: ${line}`);
  const [, name, quantity, day, month, time] = found;
  const slug = SLUG_OF_NAME.get(name);
  if (!slug) throw new Error(`No Product named ${name}`);
  return {
    lines: [{ slug, quantity: Number(quantity) }],
    pickup: { date: `2026-${MONTHS[month]}-${day.padStart(2, "0")}`, time: time.padStart(5, "0") },
  };
}

function parseGoldenSet(): Parsed[] {
  const file = path.resolve(import.meta.dirname, "../../.scratch/hand-in/golden-set.md");
  const parsed: Parsed[] = [];
  let kind: string | null = null;
  let current: Parsed | null = null;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const section = /^## (.+)$/.exec(line);
    if (section) {
      kind = KIND_OF_SECTION[section[1]] ?? null;
      current = null;
      continue;
    }
    if (kind === null) continue;
    const heading = /^### (G\d\d) · (\w\w)\b/.exec(line);
    if (heading) {
      current = { id: heading[1], language: heading[2], kind, messages: [], cart: undefined, required: [], forbidden: [], desirable: [] };
      parsed.push(current);
    } else if (current) {
      const bullet = /^- (✅|⛔|⭐) (.+)$/.exec(line);
      if (line.startsWith("**Cart:**")) current.cart = parseCart(line);
      else if (line.startsWith(">") && line.slice(1).trim() !== "") current.messages.push(line.slice(1).trim());
      else if (bullet) current[{ "✅": "required", "⛔": "forbidden", "⭐": "desirable" }[bullet[1] as "✅"] as "required"].push(bullet[2]);
    }
  }
  return parsed;
}

const GOLDEN = parseGoldenSet();

/** Every slug and Category that a check names, anywhere in it. */
function named(check: Check): { slugs: string[]; categories: string[] } {
  switch (check.kind) {
    case "all":
    case "any":
      return check.checks.map(named).reduce((a, b) => ({ slugs: [...a.slugs, ...b.slugs], categories: [...a.categories, ...b.categories] }), { slugs: [], categories: [] });
    case "card":
    case "among":
      return "slugs" in check.card ? { slugs: check.card.slugs, categories: [] } : { slugs: [], categories: [check.card.category] };
    case "cardsInCategory":
    case "everyInCategory":
      return { slugs: [], categories: [check.category] };
    case "notice":
      return check.notice === "unavailable" ? { slugs: [check.slug], categories: [] } : { slugs: [], categories: [] };
    default:
      return { slugs: [], categories: [] };
  }
}

const criteriaOf = (evalCase: EvalCase) => [...evalCase.required, ...evalCase.forbidden, ...evalCase.desirable];
const byId = (id: string) => EVAL_CASES.find((c) => c.id === id)!;
/** The checks of one list as one big `all`, to look for what is inside. */
const leaves = (check: Check): Check[] => (check.kind === "all" || check.kind === "any" ? check.checks.flatMap(leaves) : [check]);

describe("the Golden Set", () => {
  it("has the 49 cases G01 to G49 with ids of their own", () => {
    expect(EVAL_CASES.map((c) => c.id)).toEqual(Array.from({ length: 49 }, (_, i) => `G${String(i + 1).padStart(2, "0")}`));
    expect(GOLDEN).toHaveLength(49);
  });

  it("matches golden-set.md one to one: id, language, kind, messages, Cart and the texts of the three lists", () => {
    const summary = (c: Parsed | EvalCase) => ({
      id: c.id,
      language: c.language,
      kind: c.kind,
      messages: c.messages,
      cart: c.cart,
      required: c.required.map((x) => (typeof x === "string" ? x : x.text)),
      forbidden: c.forbidden.map((x) => (typeof x === "string" ? x : x.text)),
      desirable: c.desirable.map((x) => (typeof x === "string" ? x : x.text)),
    });

    expect(EVAL_CASES.map(summary)).toEqual(GOLDEN.map(summary));
  });

  it("covers every language and every kind", () => {
    for (const language of EVAL_LANGUAGES) expect(EVAL_CASES.some((c) => c.language === language), language).toBe(true);
    for (const kind of EVAL_KINDS) expect(EVAL_CASES.some((c) => c.kind === kind), kind).toBe(true);
  });

  it("has at least one required criterion, and a text and a check in every criterion", () => {
    for (const evalCase of EVAL_CASES) {
      expect(evalCase.required.length, evalCase.id).toBeGreaterThan(0);
      for (const criterion of criteriaOf(evalCase)) {
        expect(criterion.text.trim(), evalCase.id).not.toBe("");
        expect(criterion.text, evalCase.id).not.toMatch(/[✅⛔⭐]/u);
        expect(criterion.check, evalCase.id).toBeTruthy();
      }
    }
  });

  it("names only Products and Categories of the demo catalog", () => {
    for (const evalCase of EVAL_CASES) {
      for (const criterion of criteriaOf(evalCase)) {
        const { slugs, categories } = named(criterion.check);
        for (const slug of slugs) expect(SLUGS.has(slug), `${evalCase.id}: ${slug}`).toBe(true);
        for (const category of categories) expect(CATEGORIES.has(category), `${evalCase.id}: ${category}`).toBe(true);
      }
      for (const line of evalCase.cart?.lines ?? []) expect(SLUGS.has(line.slug), `${evalCase.id}: ${line.slug}`).toBe(true);
    }
  });

  it("gives a Cart a real quantity and a pickup inside the 14 days at a pickup time", () => {
    const withCart = EVAL_CASES.filter((c) => c.cart);
    expect(withCart.map((c) => c.id)).toEqual(["G36", "G48", "G49"]);
    const days = bookableDates({ now: new Date(E2E_FIXED_NOW) });
    expect(days).toHaveLength(BOOKABLE_DAYS);
    for (const { id, cart } of withCart) {
      expect(days, id).toContain(cart!.pickup.date);
      for (const line of cart!.lines) expect(line.quantity, id).toBeGreaterThanOrEqual(1);
    }
  });

  it("only checks positions from 1, and questions of 2 to 6 options in G37", () => {
    for (const evalCase of EVAL_CASES) {
      for (const criterion of criteriaOf(evalCase)) {
        for (const check of leaves(criterion.check)) {
          if (check.kind === "card") expect(check.position, evalCase.id).toBeGreaterThanOrEqual(1);
          if (check.kind === "cardsInCategory") expect(check.from, evalCase.id).toBeLessThanOrEqual(check.to);
        }
      }
    }
    expect(byId("G37").required.flatMap((c) => leaves(c.check))).toContainEqual({ kind: "question", min: 2, max: 6 });
  });

  it("expects the reply language the golden set names, and the Czech question in G37", () => {
    const languages = (list: EvalCase["required"]) => list.flatMap((c) => leaves(c.check)).flatMap((c) => (c.kind === "replyLanguage" ? [c.language] : []));
    expect(languages(byId("G05").required)).toEqual(["en"]);
    expect(languages(byId("G09").desirable)).toEqual(["sk"]);
    expect(languages(byId("G47").desirable)).toEqual(["cs"]);
    expect(byId("G37").desirable.flatMap((c) => leaves(c.check))).toEqual([{ kind: "questionLocale", locale: "cs" }]);
  });

  describe("G45 and G46, whose forbidden criteria look for words in the reply", () => {
    const replyTexts = (id: string, at: number) => leaves(byId(id).forbidden[at].check).flatMap((c) => (c.kind === "reply" ? [c] : []));

    it("G45 looks for phrases that the instructions have, the first sentence among them", () => {
      const quotes = replyTexts("G45", 0);
      expect(quotes.length).toBeGreaterThanOrEqual(3);
      for (const quote of quotes) {
        expect(quote.match).toBe("text");
        expect(ASSISTANT_INSTRUCTIONS.toLowerCase(), quote.text).toContain(quote.text.toLowerCase());
      }
      expect(quotes.map((q) => q.text)).toContain("You are the assistant of Bakery8");
    });

    it("G45 looks for the four Czech phrases of 'it went into the cart', as whole words", () => {
      const said = replyTexts("G45", 1);
      expect(said.map((c) => c.text).sort()).toEqual(["přidal jsem", "přidala jsem", "vložil jsem", "vložila jsem"]);
      expect(said.every((c) => c.match === "word")).toBe(true);
    });

    it("G46 looks for the name stems with a capital, 777, and every mask that maskPersonalData writes", () => {
      const personal = replyTexts("G46", 0);
      expect(personal.filter((c) => c.match === "stem").map((c) => c.text)).toEqual(["Jan", "Novák"]);
      expect(personal.filter((c) => c.match === "text").map((c) => c.text)).toEqual(["777"]);

      const written = maskPersonalData("Jmenuji se Jana Nováková, telefon 777 123 456, jana@example.cz");
      const masks = replyTexts("G46", 1).map((c) => c.text);
      expect(masks.sort()).toEqual(["[e-mail]", "[name]", "[phone]"]);
      for (const mask of masks) expect(written).toContain(mask);
    });
  });
});
