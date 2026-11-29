import { describe, expect, it } from "vitest";
import { productPhotoPath } from "./photos";

describe("productPhotoPath", () => {
  it("is the public path of the Product's WebP", () => {
    expect(productPhotoPath("rohlik")).toBe("/products/rohlik.webp");
    expect(productPhotoPath("dort-medovnik")).toBe("/products/dort-medovnik.webp");
  });
});
