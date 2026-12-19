# 03: Nightly reset of the demo

**What to build:** Every night, Vercel Cron calls a protected route that runs the seed, so the demo returns to its starting state. The footer and the docs say so.

**Blocked by:** 02 Seed three weeks of Reservations

**Status:** ready-for-agent

**Tests first:**
- Route tests for `GET /api/cron/reset`:
  - no `Authorization` header: 401, and nothing changes;
  - a wrong secret: 401;
  - `CRON_SECRET` not set: refused (500), and nothing changes;
  - the right secret: 200, and the database holds the full seed again (a Reservation added before the call is gone).
- The footer's new string exists in all five languages (`src/i18n/messages.test.ts`).

- [x] `vercel.json` has `"crons": [{ "path": "/api/cron/reset", "schedule": "0 2 * * *" }]`.
- [x] The route compares the secret in constant time and logs neither the secret nor the header.
- [x] The route is reachable without a Staff session: the proxy lets it through.
- [x] `maxDuration` covers the seed. Measure how long the full seed takes on the test database, and stay within the Hobby plan's limit.
- [x] The footer's demo note adds: "Ukázková data se každou noc vracejí do výchozího stavu." (Czech first, then en, vi, uk and ru).
- [x] `.env.example` and `scripts/setup.sh` (with its test) ask for `CRON_SECRET`, say how to make one (`openssl rand -hex 32`), and say to set it in Vercel.
- [x] `docs/testing.md` says how to reset by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://bakery8.vercel.app/api/cron/reset`.

## Comments

- Vercel Cron facts, checked on 2026-12-19 (vercel.com is not reachable from the agent's network, so don't try to fetch it):
  - Vercel calls the path with GET, only on the production deployment.
  - With `CRON_SECRET` set in the project, Vercel sends `Authorization: Bearer <CRON_SECRET>`. A changed secret takes effect only after the next deployment.
  - On Hobby a cron job runs at most once a day, at any minute of the hour it names, and the expression is in UTC.
  - Vercel now calls `crons` a legacy feature, replaced by Schedules (in beta). `crons` still works, and existing jobs migrate on their own after 30 June 2027. Use `crons`: the auth of Schedules isn't documented yet.
- Read the route handler guide in `node_modules/next/dist/docs/` first (AGENTS.md), including how this Next.js version sets `maxDuration` and the proxy (formerly middleware).
- Setting `CRON_SECRET` in Vercel is the owner's step. It goes in the checklist of ticket 12.
- Done on 2026-12-19:
  - The route is `src/app/api/cron/reset/route.ts`, with `maxDuration = 60`. It uses `getDb()`, as `scripts/db-seed.mts` does.
  - The proxy covers only `/staff` and `/api/staff`, so the route needs no Staff session. The footer's note is a separate string, `Footer.demoReset`.
  - The wizard makes `CRON_SECRET` in its "Local secrets" stage, as it makes `BETTER_AUTH_SECRET`.
  - Still to do: the owner sets `CRON_SECRET` in Vercel and redeploys (ticket 12's checklist).
