import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["src/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    setupFiles: ["tests/setup.ts"],
    // The test files share one database, so they run one at a time.
    fileParallelism: false,
    // Vitest never reads .env.local. tests/setup.ts points the app at the test database.
  },
});
