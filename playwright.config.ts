import { existsSync, readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { E2E_DATABASE_URL, E2E_FIXED_NOW } from "./tests/support/database";
import { TEST_BOT_TOKEN } from "./tests/support/init-data";

const PORT = 3210;

// Key names only, never values.
function envLocalKeys(): string[] {
  if (!existsSync(".env.local")) return [];
  return readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .map((line) => /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1])
    .filter((key): key is string => key !== undefined);
}

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // One database, so one test at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // A fake microphone that is always allowed: the voice test records a real clip with a real MediaRecorder.
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  // Mobile first: the layout is designed for a phone.
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
  webServer: {
    // A production build with fakes and a fixed clock. `npm run build` does not migrate.
    command: `npm run build && npm run start -- --port ${PORT}`,
    // Not the menu: the server starts before the global setup has created and seeded the database.
    url: `http://localhost:${PORT}/favicon.ico`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      // Next never overwrites a variable that is already set, so "" keeps the real keys of .env.local out of the server.
      ...Object.fromEntries(envLocalKeys().map((key) => [key, ""])),
      DATABASE_URL: E2E_DATABASE_URL,
      BAKERY_FAKES: "1",
      BAKERY_FIXED_NOW: E2E_FIXED_NOW,
      // Better Auth refuses its default secret in a production build, and the blanked .env.local leaves it empty.
      BETTER_AUTH_SECRET: "e2e-secret-only-for-playwright-0123456789abcdef",
      // The origin that cookies and the origin check are built for.
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      // The Mini App checks the init data that e2e/mini-app.spec.ts signs with this token (it belongs to no bot).
      TELEGRAM_BOT_TOKEN: TEST_BOT_TOKEN,
    },
  },
});
