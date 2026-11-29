import { describe, expect, it } from "vitest";
import { DEMO_CATALOG } from "./demo-data";
import { PHOTO_SUBJECTS } from "./photo-subjects";

describe("the photo subjects", () => {
  it("have exactly one subject per demo Product, keyed by slug", () => {
    const slugs = DEMO_CATALOG.flatMap((c) => c.products.map((p) => p.slug));
    expect(Object.keys(PHOTO_SUBJECTS).sort()).toEqual([...slugs].sort());
  });

  it("are non-empty English sentences without a trailing full stop (the style is appended)", () => {
    for (const [slug, subject] of Object.entries(PHOTO_SUBJECTS)) {
      expect(subject.trim().length, slug).toBeGreaterThan(30);
      expect(subject, slug).not.toMatch(/\.$/);
    }
  });
});
