import { readdirSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { beforeAll, describe, expect, it } from "vitest";
import { STAFF_AREA_HEADER } from "@/i18n/locale";
import { config, proxy } from "@/proxy";
import { bakerCookie, customerCookie, staffCookie } from "../../tests/support/staff";

/**
 * THE list of every Staff route. Each later ticket that adds a Staff page or a Staff API route (the baker account,
 * ticket 26, may) adds it here: one entry with the route as its file path says it (dynamic
 * segments in brackets) and one concrete URL. The completeness tests below fail for a route file
 * with no entry, and the other tests walk every entry through the proxy and (for API routes)
 * through the handler itself.
 */
const STAFF_PAGES = [
  { route: "/staff", url: "/staff" },
  { route: "/staff", url: "/staff?den=2026-12-02" },
  { route: "/staff/vydej", url: "/staff/vydej" },
  { route: "/staff/vydej", url: "/staff/vydej?q=R-4821" },
  { route: "/staff/vydej/[id]", url: "/staff/vydej/1" },
  { route: "/staff/telefon", url: "/staff/telefon" },
  { route: "/staff/telefon", url: "/staff/telefon?hotovo=1" },
  { route: "/staff/baleni", url: "/staff/baleni" },
  { route: "/staff/baleni", url: "/staff/baleni?den=2026-12-02" },
  { route: "/staff/peceni", url: "/staff/peceni" },
  { route: "/staff/peceni", url: "/staff/peceni?den=2026-12-02" },
  { route: "/staff/peceni/tisk", url: "/staff/peceni/tisk?den=2026-12-02" },
  { route: "/staff/vecer", url: "/staff/vecer" },
  { route: "/staff/vecer", url: "/staff/vecer?den=2026-11-30" },
  { route: "/staff/prehled", url: "/staff/prehled" },
  { route: "/staff/prehled", url: "/staff/prehled?nove=1" },
  { route: "/staff/prehled/nakup", url: "/staff/prehled/nakup" },
  { route: "/staff/prehled/nakup", url: "/staff/prehled/nakup?dni=3" },
  { route: "/staff/prehled/poptavka", url: "/staff/prehled/poptavka" },
  { route: "/staff/prehled/ai", url: "/staff/prehled/ai" },
  { route: "/staff/nastaveni", url: "/staff/nastaveni" },
  { route: "/staff/nastaveni/vyrobky/novy", url: "/staff/nastaveni/vyrobky/novy" },
  { route: "/staff/nastaveni/vyrobky/[id]", url: "/staff/nastaveni/vyrobky/1" },
  { route: "/staff/nastaveni/rozvrh", url: "/staff/nastaveni/rozvrh" },
  { route: "/staff/nastaveni/rozvrh/[id]", url: "/staff/nastaveni/rozvrh/1" },
  { route: "/staff/nastaveni/den", url: "/staff/nastaveni/den" },
  { route: "/staff/nastaveni/den", url: "/staff/nastaveni/den?den=2026-12-02" },
  { route: "/staff/nastaveni/navrhy", url: "/staff/nastaveni/navrhy" },
  { route: "/staff/nastaveni/navrhy", url: "/staff/nastaveni/navrhy?den=2026-12-04" },
  { route: "/staff/nastaveni/limity", url: "/staff/nastaveni/limity" },
];

type RouteModule = Record<
  string,
  (request: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>
>;

const STAFF_API: {
  route: string;
  method: "POST";
  url: string;
  params: Record<string, string>;
  load: () => Promise<RouteModule>;
}[] = [
  {
    route: "/api/staff/assistant",
    method: "POST",
    url: "/api/staff/assistant",
    params: {},
    load: () => import("@/app/api/staff/assistant/route") as unknown as Promise<RouteModule>,
  },
  {
    route: "/api/staff/phone-entry/plan",
    method: "POST",
    url: "/api/staff/phone-entry/plan",
    params: {},
    load: () => import("@/app/api/staff/phone-entry/plan/route") as unknown as Promise<RouteModule>,
  },
  {
    route: "/api/staff/reservations",
    method: "POST",
    url: "/api/staff/reservations",
    params: {},
    load: () => import("@/app/api/staff/reservations/route") as unknown as Promise<RouteModule>,
  },
  {
    route: "/api/staff/reservations/[id]/confirm",
    method: "POST",
    url: "/api/staff/reservations/1/confirm",
    params: { id: "1" },
    load: () => import("@/app/api/staff/reservations/[id]/confirm/route") as unknown as Promise<RouteModule>,
  },
  {
    route: "/api/staff/reservations/[id]/decline",
    method: "POST",
    url: "/api/staff/reservations/1/decline",
    params: { id: "1" },
    load: () => import("@/app/api/staff/reservations/[id]/decline/route") as unknown as Promise<RouteModule>,
  },
  {
    route: "/api/staff/reservations/[id]/refund",
    method: "POST",
    url: "/api/staff/reservations/1/refund",
    params: { id: "1" },
    load: () => import("@/app/api/staff/reservations/[id]/refund/route") as unknown as Promise<RouteModule>,
  },
  {
    route: "/api/staff/reservations/[id]/simulate-payment",
    method: "POST",
    url: "/api/staff/reservations/1/simulate-payment",
    params: { id: "1" },
    load: () => import("@/app/api/staff/reservations/[id]/simulate-payment/route") as unknown as Promise<RouteModule>,
  },
  {
    route: "/api/staff/reservations/[id]/pickup",
    method: "POST",
    url: "/api/staff/reservations/1/pickup",
    params: { id: "1" },
    load: () => import("@/app/api/staff/reservations/[id]/pickup/route") as unknown as Promise<RouteModule>,
  },
];

const SIGN_IN = "/staff/prihlaseni";
const ORIGIN = "http://localhost:3000";

function request(url: string, method: string, cookie?: string) {
  return new NextRequest(`${ORIGIN}${url}`, { method, headers: cookie ? { cookie } : {} });
}

/** The only Staff pages a baker opens; every other page and every API route is the owner's. */
const BAKER_ROUTES = ["/staff/peceni", "/staff/peceni/tisk"];
const BAKER_PAGES = STAFF_PAGES.filter((p) => BAKER_ROUTES.includes(p.route));
const OWNER_ONLY_PAGES = STAFF_PAGES.filter((p) => !BAKER_ROUTES.includes(p.route));

let owner: string;
let baker: string;
let customer: string;

beforeAll(async () => {
  owner = await staffCookie();
  baker = await bakerCookie();
  customer = await customerCookie();
});

describe("the proxy in front of the Staff routes", () => {
  describe.each([
    ["no session", () => undefined],
    ["a Customer session (no role)", () => customer],
  ])("with %s", (_name, cookie) => {
    it.each(STAFF_PAGES)("redirects the page $url to sign-in, remembering where to come back", async ({ url }) => {
      const response = await proxy(request(url, "GET", cookie()));
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(`${ORIGIN}${SIGN_IN}?next=${encodeURIComponent(url)}`);
    });

    it.each(STAFF_API)("answers 401 JSON for $method $url", async ({ url, method }) => {
      const response = await proxy(request(url, method, cookie()));
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    });
  });

  it("lets the owner's session through to every Staff route", async () => {
    for (const { url } of STAFF_PAGES) {
      expect((await proxy(request(url, "GET", owner))).headers.get("x-middleware-next")).toBe("1");
    }
    for (const { url, method } of STAFF_API) {
      expect((await proxy(request(url, method, owner))).headers.get("x-middleware-next")).toBe("1");
    }
  });

  describe("with a baker session", () => {
    it.each(BAKER_PAGES)("lets the Bake Plan page $url through, marked as a Staff request", async ({ url }) => {
      const response = await proxy(request(url, "GET", baker));
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get(`x-middleware-request-${STAFF_AREA_HEADER}`)).toBe("1");
    });

    it("has exactly the three Bake Plan URLs to let through", () => {
      expect(BAKER_PAGES.map((p) => p.url)).toEqual(["/staff/peceni", "/staff/peceni?den=2026-12-02", "/staff/peceni/tisk?den=2026-12-02"]);
    });

    it.each(OWNER_ONLY_PAGES)("redirects the page $url to the Bake Plan", async ({ url }) => {
      const response = await proxy(request(url, "GET", baker));
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(`${ORIGIN}/staff/peceni`);
    });

    it.each(STAFF_API)("answers 401 JSON for $method $url", async ({ url, method }) => {
      const response = await proxy(request(url, method, baker));
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    });
  });

  it("lets the sign-in page through without a session", async () => {
    expect((await proxy(request(SIGN_IN, "GET"))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(request(`${SIGN_IN}?next=%2Fstaff`, "GET"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("marks every request it lets through as a Staff request, so its screens are Czech", async () => {
    const marked = `x-middleware-request-${STAFF_AREA_HEADER}`;
    const responses = [
      ...(await Promise.all(STAFF_PAGES.map(({ url }) => proxy(request(url, "GET", owner))))),
      ...(await Promise.all(STAFF_API.map(({ url, method }) => proxy(request(url, method, owner))))),
      await proxy(request(SIGN_IN, "GET")),
    ];
    for (const response of responses) {
      expect(response.headers.get(marked)).toBe("1");
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("covers every listed URL and the sign-in page, and nothing public", () => {
    for (const { url } of [...STAFF_PAGES, ...STAFF_API, { url: SIGN_IN }]) {
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(true);
    }
    for (const url of ["/", "/rezervace/abc", "/api/checkout", "/api/auth/sign-in/email", "/stafford"]) {
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(false);
    }
  });
});

describe("every Staff API handler checks the session itself", () => {
  it.each(STAFF_API)("$method $url returns 401 without a session, for a Customer and for a baker", async ({ load, method, url, params }) => {
    const handler = (await load())[method];
    for (const cookie of [undefined, customer, baker]) {
      const response = await handler(request(url, method, cookie), { params: Promise.resolve(params) });
      expect(response.status).toBe(401);
    }
  });
});

describe("the list is complete", () => {
  /** Route files under src/app/<dir> as the URL pattern they serve: "api/staff/x/[id]/route.ts" -> "/api/staff/x/[id]". */
  function routesIn(dir: string, file: "page.tsx" | "route.ts"): string[] {
    const root = path.join(process.cwd(), "src", "app", dir);
    return (readdirSync(root, { recursive: true, encoding: "utf8" }) as string[])
      .map((entry) => entry.split(path.sep))
      .filter((parts) => parts.at(-1) === file)
      .map((parts) => "/" + [dir, ...parts.slice(0, -1)].join("/"));
  }

  it("has an entry for every Staff page (the sign-in page is the one exception)", () => {
    const listed = new Set(STAFF_PAGES.map((p) => p.route));
    const missing = routesIn("staff", "page.tsx").filter((route) => route !== SIGN_IN && !listed.has(route));
    expect(missing).toEqual([]);
  });

  it("has an entry for every Staff API route", () => {
    const listed = new Set(STAFF_API.map((r) => r.route));
    expect(routesIn("api/staff", "route.ts").filter((route) => !listed.has(route))).toEqual([]);
  });

  it("lists only routes that exist", () => {
    const pages = new Set(routesIn("staff", "page.tsx"));
    const apis = new Set(routesIn("api/staff", "route.ts"));
    expect(STAFF_PAGES.filter((p) => !pages.has(p.route))).toEqual([]);
    expect(STAFF_API.filter((r) => !apis.has(r.route))).toEqual([]);
  });
});
