# 02: Walking skeleton: the menu on the live site

**What to build:** A site deployed on Vercel that shows the bakery's menu from the database, in Czech, with the language switcher for en/vi/uk/ru already wired up (strings may stay Czech until ticket 21). The team works test-first, so this ticket also builds the test infrastructure every later ticket relies on.

**Blocked by:** 01 Setup wizard for accounts and keys

**Status:** ready-for-agent

**Tests first:** a Playwright smoke test that opens the menu, and a Vitest test for the language fallback.

- [ ] The production URL shows Products from Neon, grouped by category.
- [ ] Czech is the default. Browser-language detection and the switcher work, and an unknown language such as "de" falls back to Czech (tested).
- [ ] The footer reads "Bakery8 – fiktivní pekárna, demo. Nezadávejte skutečné údaje."
- [ ] The layout is mobile-first.
- [ ] Test database: Vitest runs against a real Postgres (a Neon branch or a local container) that is reset between test files. The same tests run in GitHub Actions on every push.
- [ ] Clock: one clock module, in Europe/Prague, is the only source of "now" in app code, and tests can set it. A check fails when app code reads the system time directly.
- [ ] Fakes: outside services are reached through one dependency container, so tests can inject fakes. Later tickets add only the fake they need (model, Telegram, Stripe, Turnstile, Deepgram).
- [ ] Playwright runs against a build that uses the fakes and a fixed clock.
- [ ] A short testing guide in the repo names the seams (availability, reservation service, assistant engine, webhook handlers, Playwright). It also states the rule that tests call no real outside service except Postgres.
