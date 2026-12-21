import { describe, expect, it } from "vitest";
import { DEMO_CATALOG } from "@/db/demo-data";
import { keytermsOf } from "./keyterms";

describe("keytermsOf", () => {
  it("gives the single words of the names, lower case, each once, in the order they first come", () => {
    expect(keytermsOf(["Makový koláč", "Tvarohový koláč"])).toEqual(["makový", "koláč", "tvarohový"]);
  });

  it("splits at hyphens", () => {
    expect(keytermsOf(["Pšenično-žitný chléb"])).toEqual(["pšenično", "žitný", "chléb"]);
  });

  it("leaves out words shorter than three letters", () => {
    expect(keytermsOf(["Ořechový chléb s rozinkami"])).toEqual(["ořechový", "chléb", "rozinkami"]);
  });

  it("counts letters, not bytes: 'mì' is two", () => {
    expect(keytermsOf(["Bánh mì bageta"])).toEqual(["bánh", "bageta"]);
  });

  it("lower-cases a name that begins with a capital, once, across names", () => {
    expect(keytermsOf(["Rohlík", "Celozrnný rohlík"])).toEqual(["rohlík", "celozrnný"]);
  });

  it("gives nothing for no names", () => {
    expect(keytermsOf([])).toEqual([]);
  });

  it("gives at most 100 for the Czech names of the demo catalog", () => {
    const names = DEMO_CATALOG.flatMap((category) => category.products.map((product) => product.name));

    expect(keytermsOf(names).length).toBeLessThanOrEqual(100);
  });
});
