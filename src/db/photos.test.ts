import { describe, expect, it } from "vitest";
import { cropBox, isStockPhoto, productPhotoPath, uploadedPhotoId, uploadedPhotoPath } from "./photos";

describe("productPhotoPath", () => {
  it("is the public path of the Product's WebP", () => {
    expect(productPhotoPath("rohlik")).toBe("/products/rohlik.webp");
    expect(productPhotoPath("dort-medovnik")).toBe("/products/dort-medovnik.webp");
  });
});

describe("cropBox", () => {
  it("is the whole image for a 4:3 image with no focus and no zoom", () => {
    expect(cropBox({ width: 1600, height: 1200 })).toEqual({ left: 0, top: 0, width: 1600, height: 1200 });
  });

  it("is the full-height 4:3 box, centred, for a landscape image", () => {
    expect(cropBox({ width: 2000, height: 1000 })).toEqual({ left: 334, top: 0, width: 1333, height: 1000 });
  });

  it("is the full-width 4:3 box, centred, for a portrait image", () => {
    expect(cropBox({ width: 1200, height: 1600 })).toEqual({ left: 0, top: 350, width: 1200, height: 900 });
  });

  it("follows the focus", () => {
    expect(cropBox({ width: 2000, height: 1000, focus: { x: 0.6, y: 0.5 } })).toEqual({
      left: 534,
      top: 0,
      width: 1333,
      height: 1000,
    });
  });

  it("moves, and does not shrink, a box that a focus near the edge would push outside", () => {
    expect(cropBox({ width: 2000, height: 1000, focus: { x: 0.02, y: 0.5 } })).toEqual({ left: 0, top: 0, width: 1333, height: 1000 });
    expect(cropBox({ width: 2000, height: 1000, focus: { x: 1, y: 0.5 } })).toEqual({ left: 667, top: 0, width: 1333, height: 1000 });
    expect(cropBox({ width: 1200, height: 1600, focus: { x: 0.5, y: 0 } })).toEqual({ left: 0, top: 0, width: 1200, height: 900 });
    expect(cropBox({ width: 1200, height: 1600, focus: { x: 0.5, y: 1 } })).toEqual({ left: 0, top: 700, width: 1200, height: 900 });
  });

  it("halves both sides around the focus for zoom 2", () => {
    expect(cropBox({ width: 1600, height: 1200, focus: { x: 0.5, y: 0.5 }, zoom: 2 })).toEqual({
      left: 400,
      top: 300,
      width: 800,
      height: 600,
    });
    expect(cropBox({ width: 1600, height: 1200, focus: { x: 0.25, y: 0.75 }, zoom: 2 })).toEqual({
      left: 0,
      top: 600,
      width: 800,
      height: 600,
    });
  });

  it("stays inside the image with a zoom and a focus in a corner", () => {
    expect(cropBox({ width: 1600, height: 1200, focus: { x: 1, y: 1 }, zoom: 2 })).toEqual({ left: 800, top: 600, width: 800, height: 600 });
  });
});

describe("isStockPhoto", () => {
  it("is true for the photos that ship with the app, and false for an upload", () => {
    expect(isStockPhoto("/products/rohlik.webp")).toBe(true);
    expect(isStockPhoto(productPhotoPath("dort-medovnik"))).toBe(true);
    expect(isStockPhoto("/photos/12.webp")).toBe(false);
    expect(isStockPhoto(uploadedPhotoPath(3))).toBe(false);
  });
});

describe("the path of an upload", () => {
  it("is /photos/<id>.webp, and the id can be read back", () => {
    expect(uploadedPhotoPath(12)).toBe("/photos/12.webp");
    expect(uploadedPhotoId("/photos/12.webp")).toBe(12);
  });

  it("reads no id from anything else", () => {
    for (const path of ["/products/rohlik.webp", "/photos/0.webp", "/photos/01.webp", "/photos/1.jpg", "/photos/1.webp/x", "/photos/-1.webp", "/photos/99999999999.webp", "/photos/.webp", "https://x.test/photos/1.webp"]) {
      expect(uploadedPhotoId(path), path).toBeNull();
    }
  });
});
