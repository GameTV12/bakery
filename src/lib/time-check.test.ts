import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

const eslint = new ESLint({ cwd: process.cwd() });

async function lint(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.ruleId === "no-restricted-syntax");
}

describe("time check (ESLint)", () => {
  // Pays for the cold load of the ESLint config once, so no single test goes over Vitest's 5 s.
  beforeAll(async () => {
    await lint("", "src/lib/sample.ts");
  }, 30_000);

  const forbidden = {
    "Date.now()": "export const a = Date.now();",
    "new Date() without arguments": "export const a = new Date();",
    "Date() called as a function": "export const a = Date();",
    "Temporal.Now": "export const a = Temporal.Now.instant();",
  };

  for (const [name, code] of Object.entries(forbidden)) {
    it(`fires on ${name} in app code`, async () => {
      expect(await lint(code, "src/lib/sample.ts")).toHaveLength(1);
    });
  }

  it("lets app code build dates from values", async () => {
    const code = `
      export const a = new Date("2026-12-01T10:00:00Z");
      export const b = new Date(1_800_000_000_000);
      export const c = Date.parse("2026-12-01");
    `;
    expect(await lint(code, "src/lib/sample.ts")).toHaveLength(0);
  });

  it("exempts the clock module", async () => {
    const code = "export const a = new Date(); export const b = Date.now();";
    expect(await lint(code, "src/lib/clock.ts")).toHaveLength(0);
  });

  // It lints the whole app: about 3.5 s, growing with every ticket, and over Vitest's default 5 s
  // when the machine is busy (e.g. a Playwright build running at the same time).
  it("finds no system-time read in the real app code", { timeout: 30_000 }, async () => {
    const results = await eslint.lintFiles(["src/**/*.{ts,tsx}"]);
    const found = results.flatMap((r) =>
      r.messages
        .filter((m) => m.ruleId === "no-restricted-syntax")
        .map((m) => `${r.filePath}:${m.line} ${m.message}`),
    );
    expect(found).toEqual([]);
  });
});
