import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The specs and tickets under `.scratch/` are read from disk. Each says where it stands.

const ROOT = process.cwd();

function read(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8");
}

/** The labels of the "Label in our tracker" column of docs/agents/triage-labels.md. */
function labels(): string[] {
  const rows = read("docs/agents/triage-labels.md")
    .split(/\r?\n/)
    .filter((line) => line.startsWith("|"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
  const header = rows.findIndex((cells) => cells.some((c) => c === "Label in our tracker"));
  const column = rows[header].indexOf("Label in our tracker");
  return rows
    .slice(header + 2)
    .map((cells) => cells[column].replace(/`/g, ""))
    .filter((label) => label !== "");
}

/** Every spec and every ticket under `.scratch/`, as paths from the repo root. */
function specsAndTickets(): string[] {
  const features = readdirSync(path.join(ROOT, ".scratch"), { withFileTypes: true }).filter((e) =>
    e.isDirectory(),
  );
  return features.flatMap(({ name }) => {
    const issues = readdirSync(path.join(ROOT, ".scratch", name, "issues"))
      .filter((file) => file.endsWith(".md"))
      .sort()
      .map((file) => `.scratch/${name}/issues/${file}`);
    return [`.scratch/${name}/spec.md`, ...issues];
  });
}

describe("docs/agents/triage-labels.md", () => {
  it("lists the labels of the tracker, with done among them", () => {
    expect(labels()).toEqual(
      expect.arrayContaining(["needs-triage", "needs-info", "ready-for-agent", "ready-for-human", "wontfix", "done"]),
    );
  });
});

describe("the specs and tickets under .scratch", () => {
  it("are found", () => {
    expect(specsAndTickets().length).toBeGreaterThan(40);
  });

  it.each(specsAndTickets())("%s has a status from the tracker's labels", (file) => {
    const match = read(file).match(/^\*\*Status:\*\*\s*(\S+)\s*$/m);
    expect(match, `${file} has no "**Status:** <label>" line`).not.toBeNull();
    expect(labels()).toContain(match![1].replace(/`/g, ""));
  });
});
