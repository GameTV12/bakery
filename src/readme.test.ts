import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_BAKER, DEMO_OWNER } from "@/db/seed";

// The documentation is read from disk, as a reader on GitHub sees it.

const ROOT = process.cwd();
const READMES = ["README.md", "README.cs.md"] as const;

/** Every `.md` under a folder, recursively, as paths from the repo root. */
function markdownUnder(folder: string): string[] {
  return readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const child = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return markdownUnder(child);
    return entry.name.endsWith(".md") ? [child] : [];
  });
}

const LINKED_FILES = [...READMES, ...markdownUnder("docs").sort()];

const STRIPE_TEST_CARDS = [
  "4242 4242 4242 4242",
  "4000 0020 3000 0002",
  "4000 0000 0000 9995",
  "4000 0025 0000 3155",
  "4000 0000 0000 7726",
  "4000 0000 0000 5126",
];

function read(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8");
}

function listFiles(folder: string): string[] {
  return readdirSync(path.join(ROOT, folder)).map((name) => `${folder}/${name}`);
}

/** The text without fenced code blocks; inline code is kept. */
function withoutFences(file: string): string {
  let inFence = false;
  const kept: string[] = [];
  for (const line of read(file).split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) kept.push(line);
  }
  return kept.join("\n");
}

function headingsOf(file: string): { level: number; text: string }[] {
  return [...withoutFences(file).matchAll(/^(#{1,6})\s+(.+?)\s*#*\s*$/gm)].map((m) => ({
    level: m[1].length,
    text: m[2],
  }));
}

/** GitHub's anchor of a heading: lower case, punctuation removed, letters with diacritics kept, spaces to hyphens. */
function slug(heading: string): string {
  return heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");
}

/** Every anchor the file has, with GitHub's `-1`, `-2` suffixes for repeated headings. */
function anchorsOf(file: string): Set<string> {
  const seen = new Map<string, number>();
  const anchors = new Set<string>();
  for (const { text } of headingsOf(file)) {
    const base = slug(text);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    anchors.add(n === 0 ? base : `${base}-${n}`);
  }
  return anchors;
}

/** Link targets, read without inline code, which may hold link-like text. */
function linksOf(file: string): string[] {
  const prose = withoutFences(file).replace(/`[^`]*`/g, "");
  return [...prose.matchAll(/\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)].map((m) => m[1]);
}

const isExternal = (target: string) => /^[a-z][a-z0-9+.-]*:/i.test(target);

/** A link target without its anchor, a leading `./` or a trailing slash. */
function pathOf(target: string): string {
  const withoutAnchor = target.split("#")[0];
  if (withoutAnchor === "") return "";
  return path.posix.normalize(withoutAnchor).replace(/^\.\//, "").replace(/\/+$/, "");
}

/** Targets inside the repo: relative paths and in-page anchors, not external URLs. */
function localLinksOf(file: string): string[] {
  return linksOf(file).filter((t) => !isExternal(t));
}

/** Relative paths only: no external URLs, no in-page anchors. */
function relativePaths(file: string): string[] {
  return localLinksOf(file)
    .filter((t) => !t.startsWith("#"))
    .map(pathOf);
}

function mermaidBlocks(file: string): string[] {
  return [...read(file).matchAll(/^```mermaid[^\n]*\n([\s\S]*?)^```/gm)].map((m) => m[1]);
}

describe.each(READMES)("%s", (readme) => {
  const other = readme === "README.md" ? "README.cs.md" : "README.md";

  it("links to the other language on its first line", () => {
    const first = read(readme).split(/\r?\n/)[0];
    expect(first).toContain(`](${other})`);
  });

  it("lists the demo Staff account", () => {
    const text = read(readme);
    expect(text).toContain(DEMO_OWNER.email);
    expect(text).toContain(DEMO_OWNER.password);
  });

  it("lists the demo baker account", () => {
    const text = read(readme);
    expect(text).toContain(DEMO_BAKER.email);
    expect(text).toContain(DEMO_BAKER.password);
  });

  it.each(STRIPE_TEST_CARDS)("lists the Stripe test card %s", (card) => {
    expect(read(readme)).toContain(card);
  });

  it("has the address of the live site", () => {
    expect(read(readme)).toContain("https://bakery8.vercel.app");
  });

  it("links to the glossary, the ADRs, the research, the spec, the tickets and the setup script", () => {
    const required = [
      "GLOSSARY.md",
      ...listFiles("docs/adr"),
      ...listFiles("docs/research"),
      ".scratch/bakery8/spec.md",
      ".scratch/bakery8/issues",
      ".scratch/redesign/spec.md",
      ".scratch/redesign/issues",
      ".scratch/hand-in/spec.md",
      ".scratch/hand-in/issues",
      ".scratch/hand-in/golden-set.md",
      "docs/ai-eval.md",
      "scripts/setup.sh",
    ];
    const linked = new Set(relativePaths(readme));
    expect(required.filter((target) => !linked.has(target))).toEqual([]);
  });

  describe("the section for reviewers", () => {
    const headingOf = (file: string) =>
      [...withoutFences(file).matchAll(/^##\s+(.+?)\s*#*\s*$/gm)].map((m) => m[1])[0];

    /** The text from the first `##` heading to the next `##` heading. */
    function firstSection(): string {
      const lines = withoutFences(readme).split(/\r?\n/);
      const start = lines.findIndex((l) => /^##\s/.test(l));
      const rest = lines.slice(start + 1);
      const end = rest.findIndex((l) => /^##\s/.test(l));
      return (end === -1 ? rest : rest.slice(0, end)).join("\n");
    }

    it("is the first section, and named for reviewers", () => {
      expect(headingOf(readme)).toBe(readme === "README.md" ? "For reviewers" : "Pro hodnotitele");
    });

    it("has the live site, both demo accounts and the test card", () => {
      const section = firstSection();
      for (const needle of [
        "https://bakery8.vercel.app",
        DEMO_OWNER.email,
        DEMO_OWNER.password,
        DEMO_BAKER.email,
        DEMO_BAKER.password,
        "4242 4242 4242 4242",
      ]) {
        expect(section).toContain(needle);
      }
    });
  });

  it("has exactly one Mermaid diagram", () => {
    expect(mermaidBlocks(readme)).toHaveLength(1);
  });

  it("draws WhatsApp dashed, with a dotted arrow from it", () => {
    const [block] = mermaidBlocks(readme);
    expect(block).toBeDefined();
    const lines = block.split(/\r?\n/);
    expect(lines.some((l) => /whatsapp/i.test(l) && /stroke-dasharray/.test(l))).toBe(true);
    expect(lines.some((l) => /whatsapp.*-\.->/i.test(l))).toBe(true);
  });
});

describe("the heading levels and links of the two READMEs", () => {
  const withoutEachOther = (file: string) =>
    [...new Set(
      relativePaths(file)
        .filter((t) => !READMES.includes(t as (typeof READMES)[number])),
    )].sort();

  it("have the same heading levels in the same order", () => {
    const levels = (file: string) => headingsOf(file).map((h) => h.level);
    expect(levels("README.cs.md")).toEqual(levels("README.md"));
  });

  it("have the same link targets", () => {
    expect(withoutEachOther("README.cs.md")).toEqual(withoutEachOther("README.md"));
  });
});

describe.each(LINKED_FILES)("the links of %s", (file) => {
  const targetsOf = () => localLinksOf(file);

  it("point to files and folders that exist", () => {
    const missing = targetsOf()
      .map(pathOf)
      .filter((p) => p !== "" && !existsSync(path.join(ROOT, path.dirname(file), p)));
    expect(missing).toEqual([]);
  });

  it("point to headings that exist", () => {
    const broken = targetsOf().filter((target) => {
      const [, anchor] = target.split("#");
      if (!anchor) return false;
      const rel = pathOf(target);
      const linked = rel === "" ? file : path.posix.join(path.posix.dirname(file), rel);
      const onDisk = path.join(ROOT, linked);
      if (!linked.endsWith(".md") || !existsSync(onDisk) || statSync(onDisk).isDirectory()) return false;
      return !anchorsOf(linked).has(decodeURIComponent(anchor).toLowerCase());
    });
    expect(broken).toEqual([]);
  });
});
