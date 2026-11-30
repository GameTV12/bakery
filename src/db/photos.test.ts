import { describe, expect, it } from "vitest";
import { productJpegPath, productPhotoPath } from "./photos";

describe("productPhotoPath", () => {
  it("is the public path of the Product's WebP", () => {
    expect(productPhotoPath("rohlik")).toBe("/products/rohlik.webp");
    expect(productPhotoPath("dort-medovnik")).toBe("/products/dort-medovnik.webp");
  });
});

describe("productJpegPath", () => {
  it("is the path of the JPEG copy that Telegram gets, for the path of a Product's WebP", () => {
    expect(productJpegPath("/products/rohlik.webp")).toBe("/products/rohlik.jpg");
    expect(productJpegPath("/products/dort-medovnik.webp")).toBe("/products/dort-medovnik.jpg");
  });

  it.each([
    ["no photo", ""],
    ["a JPEG already", "/products/rohlik.jpg"],
    ["another folder", "/uploads/rohlik.webp"],
    ["another site", "https://example.com/products/rohlik.webp"],
    ["a path that leaves the folder", "/products/../secret.webp"],
    ["a nested path", "/products/a/rohlik.webp"],
    ["a name with a query", "/products/rohlik.webp?x=1"],
    ["capital letters", "/products/Rohlik.webp"],
  ])("is null for %s", (_name, path) => {
    expect(productJpegPath(path)).toBeNull();
  });
});
