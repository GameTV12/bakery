import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { statusTint } from "./status-tint";

const STATUSES = ["pending", "confirmed", "picked_up", "cancelled", "no_show"] as const;

const css = readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8");

/** The hex value of a theme colour token in globals.css, by its Tailwind class suffix ("tint-pending"). */
function token(name: string): string {
  const match = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(css);
  if (!match) throw new Error(`No colour token --color-${name} in globals.css`);
  return match[1];
}

/** WCAG 2.x relative luminance of "#rrggbb". */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const suffix = (cls: string, prefix: string) => {
  expect(cls.startsWith(prefix)).toBe(true);
  return cls.slice(prefix.length);
};

describe("contrast helper", () => {
  it("gives 21:1 for black on white and 1:1 for a colour on itself", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#7a6656", "#7a6656")).toBeCloseTo(1, 5);
  });
});

describe("statusTint", () => {
  it("gives every derived status its own tint class", () => {
    expect(Object.fromEntries(STATUSES.map((s) => [s, statusTint(s).card]))).toEqual({
      pending: "bg-tint-pending",
      confirmed: "bg-tint-confirmed",
      picked_up: "bg-tint-picked-up",
      cancelled: "bg-tint-cancelled",
      no_show: "bg-tint-no-show",
    });
  });

  it("gives the Potvrzeno label its blue and every other label the body ink", () => {
    expect(statusTint("confirmed").label).toBe("text-tint-confirmed-ink");
    for (const s of STATUSES.filter((s) => s !== "confirmed")) expect(statusTint(s).label).toBe("text-ink");
  });
});

describe("status tints in globals.css", () => {
  it.each(STATUSES)("%s: ink and muted reach 4.5:1 on its tint", (status) => {
    const tint = token(suffix(statusTint(status).card, "bg-"));
    expect(contrast(token("ink"), tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token("muted"), tint)).toBeGreaterThanOrEqual(4.5);
  });

  it("the blue label reaches 4.5:1 on the confirmed tint", () => {
    const label = token(suffix(statusTint("confirmed").label, "text-"));
    const tint = token(suffix(statusTint("confirmed").card, "bg-"));
    expect(contrast(label, tint)).toBeGreaterThanOrEqual(4.5);
  });
});
