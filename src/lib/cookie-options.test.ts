import { describe, expect, it } from "vitest";
import { sameSiteOptions } from "./cookie-options";

describe("sameSiteOptions", () => {
  it("is Lax outside Vercel (local development, tests, Playwright)", () => {
    expect(sameSiteOptions({})).toEqual({ sameSite: "lax" });
    expect(sameSiteOptions({ VERCEL_ENV: "" })).toEqual({ sameSite: "lax" });
  });

  it.each(["production", "preview"])("works in a frame of Telegram Web on Vercel (%s): None, Secure and Partitioned", (VERCEL_ENV) => {
    expect(sameSiteOptions({ VERCEL_ENV })).toEqual({ sameSite: "none", secure: true, partitioned: true });
  });
});
