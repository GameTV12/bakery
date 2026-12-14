import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_CATALOG } from "./demo-data";
import { PHOTO_SOURCES } from "./photo-sources";
import { productJpegPath, productPhotoPath } from "./photos";

// The license names the project accepts for a stock photo, and the page of each (written out, not computed).
const LICENSE_URLS: Record<string, string> = {
  "Pexels License": "https://www.pexels.com/license/",
  CC0: "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
};

const slugs = DEMO_CATALOG.flatMap((category) => category.products.map((p) => p.slug));
const PUBLIC = path.resolve(import.meta.dirname, "..", "..", "public");

describe("PHOTO_SOURCES", () => {
  it("has exactly one entry for each Product, in catalog order", () => {
    expect(slugs).toHaveLength(42);
    expect(PHOTO_SOURCES.map((s) => s.slug)).toEqual(slugs);
  });

  describe.each(PHOTO_SOURCES.map((s) => [s.slug, s] as const))("%s", (_slug, entry) => {
    it("has a license from the allowed set, with its own page", () => {
      expect(Object.keys(LICENSE_URLS)).toContain(entry.license);
      expect(entry.licenseUrl).toBe(LICENSE_URLS[entry.license]);
    });

    it("has a photo page and a file on the source's own addresses", () => {
      const page = new URL(entry.page);
      const file = new URL(entry.file);
      if (entry.source === "Pexels") {
        expect(page.hostname).toBe("www.pexels.com");
        expect(page.pathname).toMatch(/^\/photo\//);
        expect(file.hostname).toBe("images.pexels.com");
      } else {
        expect(page.hostname).toBe("commons.wikimedia.org");
        expect(page.pathname).toMatch(/^\/wiki\/File:/);
        expect(file.hostname).toBe("commons.wikimedia.org");
        expect(file.pathname).toBe("/w/thumb.php");
      }
    });

    it("has an author, and a focus and zoom in range", () => {
      expect(entry.author.trim()).not.toBe("");
      if (entry.focus) {
        for (const value of [entry.focus.x, entry.focus.y]) {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(1);
        }
      }
      if (entry.zoom !== undefined) expect(entry.zoom).toBeGreaterThanOrEqual(1);
    });

    it("has its WebP and its JPEG in public/products", () => {
      const webp = productPhotoPath(entry.slug);
      expect(existsSync(path.join(PUBLIC, webp))).toBe(true);
      expect(existsSync(path.join(PUBLIC, productJpegPath(webp)!))).toBe(true);
    });
  });
});
