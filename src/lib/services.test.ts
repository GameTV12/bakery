import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssistantProduct } from "@/assistant/catalog";
import { emptyConversation } from "@/assistant/conversation";
import { buildAssistantCall } from "@/assistant/prompt";
import { generateProductTexts } from "@/catalog/texts";
import { modelCalls } from "@/db/schema";

describe("the services of the fakes mode", () => {
  beforeEach(() => {
    vi.stubEnv("BAKERY_FAKES", "1");
    vi.resetModules(); // the container builds its services once, in the mode of the first call
  });

  afterEach(() => vi.unstubAllEnvs());

  it("give a model that translates without calling anyone", async () => {
    const { getServices } = await import("./services");

    const texts = await generateProductTexts(getServices().model, { name: "Houska", description: "Kulatá." });

    expect(texts.translations.vi).toEqual({ name: "Houska (vi)", description: "Kulatá. (vi)" });
    expect(texts.descriptors.cs).toEqual(["Houska cs"]);
  });

  it("store every call of the model for the AI usage page", async () => {
    const { getServices } = await import("./services");
    const { db, model } = getServices();
    await db.delete(modelCalls);

    await generateProductTexts(model, { name: "Houska", description: "Kulatá." });
    await model.generate(buildAssistantCall({ text: "rohlík", catalog: [], conversation: emptyConversation(), cart: [], notAvailable: [] }));

    const rows = await db.select().from(modelCalls);
    expect(rows.map((r) => [r.name, r.model, r.outcome])).toEqual([
      ["product_texts", "fake", "ok"],
      ["assistant_answer", "fake", "ok"],
    ]);
    expect(rows.every((r) => (r.inputTokens ?? 0) > 0 && (r.outputTokens ?? 0) > 0 && r.latencyMs >= 0)).toBe(true);
    // Never the text of the call.
    expect(JSON.stringify(rows)).not.toContain("Houska");
  });

  it("give a speech that hears a fixed sentence", async () => {
    const { getServices } = await import("./services");
    const { speech } = getServices();

    expect(speech.available).toBe(true);
    expect(await speech.transcribe({ bytes: new Uint8Array([1]), type: "audio/webm", language: "cs", keyterms: [] })).toBe("koláč s mákem a 2 rohlíky");
  });

  describe("answer the assistant's question", () => {
    const product = (id: number, name: string, descriptors: string[] = []): AssistantProduct => ({
      id,
      category: { cs: "Pečivo" },
      name: { cs: name },
      description: { cs: "" },
      searchDescriptors: { cs: descriptors },
      priceMinor: 500,
      photo: null,
    });
    const catalog = [
      product(1, "Rohlík"),
      product(2, "Celozrnný rohlík"),
      product(3, "Makový koláč", ["koláč s mákem"]),
      product(4, "Tvarohový koláč"),
      product(5, "Houska"),
    ];

    async function ask(text: string) {
      const { getServices } = await import("./services");
      const call = buildAssistantCall({ text, catalog, conversation: emptyConversation(), cart: [], notAvailable: [] });
      return getServices().model.generate(call);
    }

    it("with one request per part of the message, its quantity, its phrase and the Products that share its words", async () => {
      expect(await ask("koláč s mákem a 2 rohlíky")).toEqual({
        reply: "Tady je, co jsem našel.",
        language: "cs",
        requests: [
          { request: 1, action: "new", phrase: "koláč s mákem", description: "koláč s mákem", quantity: null, product_id: null },
          { request: 2, action: "new", phrase: "rohlíky", description: "rohlíky", quantity: 2, product_id: null },
        ],
        matches: [
          { request: 1, product_id: 3, certainty: 100 },
          { request: 1, product_id: 4, certainty: 50 },
          { request: 2, product_id: 1, certainty: 100 },
          { request: 2, product_id: 2, certainty: 100 },
        ],
        refused: [],
        question: null,
        options: [],
      });
    });

    it("splits at commas and at and, and gives a part without a match no match", async () => {
      const answer = await ask("Houska, pizza and 3 Rohlíky");
      expect(answer.requests.map((r) => [r.phrase, r.quantity])).toEqual([
        ["Houska", null],
        ["pizza", null],
        ["Rohlíky", 3],
      ]);
      expect(answer.matches.map((m) => [m.request, m.product_id])).toEqual([[1, 5], [3, 1], [3, 2]]);
    });
  });
});
