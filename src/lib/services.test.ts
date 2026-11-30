import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateProductTexts } from "@/catalog/texts";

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
});
