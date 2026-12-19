import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { AssistantProduct } from "./catalog";
import { emptyConversation } from "./conversation";
import { ASSISTANT_INSTRUCTIONS, buildAssistantCall } from "./prompt";

// The prompt is one fixed text. These tests pin the rules that the Golden Set found missing (tickets 10 and 13), by
// the sentences that carry them: a rule that someone deletes by accident fails here, before a real model is asked.
// Whether a model follows them is for the Golden Set to say.

const text = ASSISTANT_INSTRUCTIONS.replace(/\s+/g, " ");
/** The text between a heading ("matches:") and the next one, so a rule is looked for only where it belongs. */
function section(start: string, end: string): string {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  expect(from, `"${start}" is in the instructions`).toBeGreaterThanOrEqual(0);
  expect(to, `"${end}" follows it`).toBeGreaterThan(from);
  return text.slice(from, to);
}

describe("the matches rules", () => {
  const matches = section("matches:", "reply:");

  it("no longer limits a Product named outright to one match", () => {
    expect(text).not.toContain("Only one when the customer used the product's name");
  });

  it("fills the cards: 4 matches for every request, the best first and the three nearest alternatives, fewer only in the exceptions, at most 5 each", () => {
    expect(matches).toContain("Give 4 matches for every request, also for a product named outright");
    expect(matches).toContain("the best match first, then the three nearest alternatives");
    expect(matches).toContain("give fewer only in the cases below");
    expect(matches).toContain("at most 5 per request");
    expect(matches).not.toContain("4 in all for one or two requests");
  });

  it("never offers an alternative that goes against what the customer said", () => {
    expect(matches).toContain("An alternative never goes against what the customer said");
    expect(matches).toContain('"without meat" gets nothing with meat, also when that leaves fewer than 4');
  });

  it("after a reject, gives the next best products, neither shown nor refused before", () => {
    expect(matches).toMatch(/After a "reject".*neither shown nor refused before/);
  });

  it("gives a vague word a low certainty on every match, below a product named outright", () => {
    expect(matches).toMatch(/vague word.*every match.*low certainty.*below/);
    expect(matches).toContain("named outright");
  });

  it("keeps the exceptions explicit", () => {
    expect(matches).toMatch(/quantity.*remove.*one of the cards.*exactly that product/i);
    expect(matches).toContain("No match at all when the bakery bakes nothing like it");
    expect(matches).toContain("Never give a product that the customer refused");
    expect(matches).toContain("certainty 100");
    expect(matches).toContain("Without that match the app can change nothing");
    expect(matches).toMatch(/names stays a match also when it is in not_available: never leave it out/);
  });
});

describe("the answer's other rules", () => {
  it("a no with a new wish is a refine that refuses only the shown products that do not fit it", () => {
    const requests = section("requests:", "refused:");
    expect(requests).toContain('"no, a whole cake for 8"');
    expect(requests).toMatch(/new wish.*"refine"/);
    const refused = section("refused:", "language:");
    expect(refused).toContain("only the shown products that do not fit the wish");
  });

  it('a refusal together with a new wish is a refine, whatever words it starts with', () => {
    const requests = section("requests:", "refused:");
    expect(requests).toContain(
      'a refusal together with a new wish ("no, a whole cake for 8", "none of these, something salty instead") is a "refine" too, whatever words it starts with: it refuses the shown products that do not fit the wish',
    );
    expect(requests).not.toContain('"no" with a new wish');
  });

  it('a reject is only for refusing everything shown and saying nothing about what they want instead', () => {
    const requests = section("requests:", "refused:");
    expect(requests).toContain(
      '"reject" only when they refuse everything shown for an open request and say nothing about what they want instead ("none of these", "still nothing")',
    );
    expect(requests).not.toContain("nic z toho");
  });

  it("product_id is the id from cart or last_cards for a quantity or a remove, and null otherwise", () => {
    const requests = section("requests:", "refused:");
    expect(requests).toContain(
      '- product_id: for a "quantity" or a "remove", the id of that product from cart or last_cards ("no more rolls": the roll in the cart; "the first one": the first of last_cards); null for the other actions, and when it is in neither.',
    );
    expect(requests.indexOf("- quantity:")).toBeLessThan(requests.indexOf("- product_id:"));
    expect(requests.indexOf("- product_id:")).toBeLessThan(requests.indexOf("- Several requests"));
  });

  it("Slovak letters and words make the language sk, and the reply is then in Slovak", () => {
    const language = section("language:", "matches:");
    expect(language).toContain(
      "\u044b, \u044d, \u044a and \u0451 are Russian. Slovak is not Czech: the letters \u00e4, \u00f4, \u013e, \u013a and \u0155, and Slovak words such as chlieb, ro\u017eok and m\u00e4so (Czech chl\u00e9b, rohl\u00edk, maso), make it sk, and then the reply is in Slovak, not in Czech.",
    );
  });

  it("the language is that of the customer's last message alone, and the reply and the question are written in it", () => {
    const language = section("language:", "matches:");
    expect(language).toContain("last message alone");
    expect(language).toMatch(/catalog.*state.*earlier messages.*not the customer's words/);
    expect(language).toMatch(/reply and the question.*in it/);
  });

  it("a message in Cyrillic is uk or ru, never cs or sk, and the letters that tell Ukrainian apart are named", () => {
    const language = section("language:", "matches:");
    expect(language).toContain("A message in Cyrillic is uk or ru, never cs or sk");
    // The Cyrillic letters U+0456, U+0457, U+0454 and U+0491, not the Latin i, i, e and g that look like them.
    expect(language).toContain("\u0456, \u0457, \u0454 and \u0491 are Ukrainian");
  });

  it("every food or drink asked for or asked about gets a request, also what the bakery does not sell", () => {
    const requests = section("requests:", "- request:");
    expect(requests).toMatch(/every food or drink/i);
    expect(requests).toContain("asks about");
    expect(requests).toContain("also what a bakery does not sell");
    expect(requests).toMatch(/without a match.*we don't bake it/);
  });

  it("tells that the state has the Czech name next to each id", () => {
    expect(text).toContain("cart (product_id, name, quantity)");
    expect(text).toContain("last_cards (position, product_id, name");
  });
});

describe("the answer schema", () => {
  const call = buildAssistantCall({ text: "ahoj", catalog: [], conversation: emptyConversation(), cart: [], notAvailable: [] });

  it("has language as its first key, so that the model decides it before it writes the reply", () => {
    const schema = z.toJSONSchema(call.schema as z.ZodType) as { properties: Record<string, unknown> };
    expect(Object.keys(schema.properties)[0]).toBe("language");
    expect(Object.keys(schema.properties)).toContain("reply");
  });
});

describe("the state", () => {
  const product = (id: number, cs: string): AssistantProduct => ({
    id,
    category: { cs: "Pečivo" },
    name: { cs },
    description: { cs: "" },
    searchDescriptors: {},
    priceMinor: 450,
    photo: null,
  });
  const catalog = [product(1, "Rohlík"), product(2, "Houska"), product(3, "Bageta")];
  const state = (parts: { cart?: { productId: number; quantity: number }[]; lastCards?: number[] }) => {
    const call = buildAssistantCall({
      text: "housky už nechci",
      catalog,
      conversation: { ...emptyConversation(), lastCards: parts.lastCards ?? [] },
      cart: parts.cart ?? [],
      notAvailable: [],
    });
    return JSON.parse(call.messages[1].content).state;
  };

  it("carries the Czech name next to the id of each cart line and each card", () => {
    const { cart, last_cards } = state({ cart: [{ productId: 2, quantity: 3 }], lastCards: [3, 1] });
    expect(cart).toEqual([{ product_id: 2, name: "Houska", quantity: 3 }]);
    expect(last_cards).toEqual([
      { position: 1, product_id: 3, name: "Bageta" },
      { position: 2, product_id: 1, name: "Rohlík" },
    ]);
  });

  it("has no name for an id the catalog does not know, and still the id", () => {
    expect(state({ cart: [{ productId: 99, quantity: 1 }] }).cart).toEqual([{ product_id: 99, name: null, quantity: 1 }]);
  });
});
