import { describe, expect, it } from "vitest";
import { fold } from "./fold";

describe("fold", () => {
  it("lower-cases and strips diacritics, also the đ that has no mark to split", () => {
    expect(fold("Ořechový Chléb")).toBe("orechovy chleb");
    expect(fold("Bánh Đậu")).toBe("banh dau");
  });
});
