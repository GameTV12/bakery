import { describe, expect, it } from "vitest";
import { authBaseUrl } from "./auth-url";

describe("authBaseUrl: the address cookies and origin checks are built for", () => {
  it.each([
    ["production uses the public address", { VERCEL_ENV: "production", PRODUCTION_URL: "https://bakery8.vercel.app" }, "https://bakery8.vercel.app"],
    [
      "production ignores BETTER_AUTH_URL",
      { VERCEL_ENV: "production", PRODUCTION_URL: "https://bakery8.vercel.app", BETTER_AUTH_URL: "http://localhost:3000" },
      "https://bakery8.vercel.app",
    ],
    ["a preview or the e2e server uses BETTER_AUTH_URL", { VERCEL_ENV: "preview", BETTER_AUTH_URL: "http://localhost:3210" }, "http://localhost:3210"],
    ["BETTER_AUTH_URL alone", { BETTER_AUTH_URL: "http://localhost:3210" }, "http://localhost:3210"],
    ["an empty environment is the local dev server", {}, "http://localhost:3000"],
    ["empty strings count as unset", { BETTER_AUTH_URL: "", PRODUCTION_URL: "" }, "http://localhost:3000"],
  ])("%s", (_name, env, expected) => {
    expect(authBaseUrl(env)).toBe(expected);
  });

  it.each([{ VERCEL_ENV: "production" }, { VERCEL_ENV: "production", PRODUCTION_URL: "" }])(
    "fails closed in production without PRODUCTION_URL, never falling back to localhost: %j",
    (env) => {
      expect(() => authBaseUrl(env)).toThrow(/PRODUCTION_URL/);
    },
  );
});
