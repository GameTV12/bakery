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

- [ ] `vercel.json` has `"crons": [{ "path": "/api/cron/reset", "schedule": "0 2 * * *" }]`.
- [ ] The route compares the secret in constant time and logs neither the secret nor the header.
- [ ] The route is reachable without a Staff session: the proxy lets it through.
- [ ] `maxDuration` covers the seed. Measure how long the full seed takes on the test database, and stay within the Hobby plan's limit.
- [ ] The footer's demo note adds: "Ukázková data se každou noc vracejí do výchozího stavu." (Czech first, then en, vi, uk and ru).
- [ ] `.env.example` and `scripts/setup.sh` (with its test) ask for `CRON_SECRET`, say how to make one (`openssl rand -hex 32`), and say to set it in Vercel.
- [ ] `docs/testing.md` says how to reset by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://bakery8.vercel.app/api/cron/reset`.

## Comments

- Vercel calls a cron path with GET on the production deployment. When the project has `CRON_SECRET`, Vercel sends it as `Authorization: Bearer <value>`. On the Hobby plan a cron runs at most once a day, at some minute of the hour it names. Check this against the current Vercel docs.
- Read the route handler guide in `node_modules/next/dist/docs/` first (AGENTS.md), including how this Next.js version sets `maxDuration` and the proxy (formerly middleware).
- Setting `CRON_SECRET` in Vercel is the owner's step. It goes in the checklist of ticket 12.
