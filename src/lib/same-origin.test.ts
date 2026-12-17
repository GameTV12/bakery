import { describe, expect, it } from "vitest";
import { isNotSameOrigin } from "./same-origin";

const post = (headers: Record<string, string> = {}) => new Request("http://localhost/x", { method: "POST", body: "x", headers });

describe("isNotSameOrigin", () => {
  it.each([
    ["same-origin", false],
    ["cross-site", true],
    ["same-site", true],
    ["none", true],
  ])("for Sec-Fetch-Site %s is %s", (site, expected) => {
    expect(isNotSameOrigin(post({ "sec-fetch-site": site }))).toBe(expected);
  });

  it("lets a request through that has no Sec-Fetch-Site", () => {
    expect(isNotSameOrigin(post())).toBe(false);
  });
});
