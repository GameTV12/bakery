import { describe, expect, it } from "vitest";
import type { AssistantProduct } from "./catalog";
import { assistantTexts } from "./texts";

const product: AssistantProduct = {
  id: 1,
  category: { cs: "Pečivo" },
  name: { cs: "Rohlík", en: "Roll" },
  description: { cs: "" },
  searchDescriptors: {},
  priceMinor: 450,
  photo: null,
};

const texts = assistantTexts("cs", "2026-12-01");

describe("assistantTexts", () => {
  it("says the overloaded sentence of the ticket, with no full stop", () => {
    expect(texts.overloaded).toBe("AI pomocník je teď přetížený, vyberte prosím z menu");
  });

  it("has a default question", () => {
    expect(texts.question).toBe("Co přesně hledáte? Vyberte, nebo to popište jinak.");
  });

  it("says that nothing like the phrase is baked", () => {
    expect(texts.notice({ kind: "not_found", phrase: "pizza" })).toBe("Nic jako „pizza“ nepečeme.");
  });

  it("says that nothing more is left when the Customer refused all that matches", () => {
    expect(texts.notice({ kind: "no_more", phrase: "koláč" })).toBe("Nic dalšího jako „koláč“ už nemáme.");
  });

  it("names the Products that did not fit in one message", () => {
    expect(texts.notice({ kind: "too_many", phrases: ["rohlík", "houska"] })).toBe(
      "Najednou vyhledám nejvýše 10 výrobků. Zbytek (rohlík, houska) napište prosím do další zprávy.",
    );
  });

  it.each([
    [{ left: 5, next: { date: "2026-12-01", time: "14:30" } }, "Rohlík: v tento čas zbývá jen 5 ks, 8 ks nejdříve dnes v 14:30."],
    [{ left: 5, next: null }, "Rohlík: v tento čas zbývá jen 5 ks."],
    [{ left: 0, next: { date: "2026-12-02", time: "9:00".padStart(5, "0") } }, "Rohlík: 8 ks nejdříve zítra v 9:00."],
    [{ left: 0, next: { date: "2026-12-05", time: "09:00" } }, "Rohlík: 8 ks nejdříve so 5. 12. v 9:00."],
    [{ left: 0, next: null }, "Rohlík: 8 ks v nejbližších 14 dnech nelze rezervovat."],
  ])("says what is left and when a Product is next available: %j", ({ left, next }, sentence) => {
    expect(texts.notice({ kind: "unavailable", product, quantity: 8, left, next })).toBe(sentence);
  });
});
