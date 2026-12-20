# 11: README and docs for the hand-in

**What to build:** The README, in English with a Czech twin, starts with a guide for reviewers, and every stale line goes. The docs follow the code, and every finished ticket and spec says `done`.

**Blocked by:** 01–10

**Status:** done

**Tests first:**
- Update `src/readme.test.ts` where the README's structure changes:
  - both READMEs link each other at the top;
  - the reviewer section has the live link, both demo accounts and the test card;
  - the README links every ADR, the three specs and their tickets.
- A test that every `.scratch/*/issues/*.md` and every `spec.md` has a status from `docs/agents/triage-labels.md`.

- [x] README.md starts with a "Česky" link to README.cs.md, then the section for reviewers, as the spec lists it:
  - the link;
  - the two accounts;
  - the test card 4242 4242 4242 4242 (any future date, any CVC);
  - a 10-minute tour;
  - what is on;
  - what is off and why, with the Telegram removal (ADR 0003, commit fcbe214);
  - the nightly reset;
  - the limits.
- [x] README.cs.md says the same in Czech and links back to README.md.
- [x] The stale lines go: Stripe and voice "not live", tickets 12 and 23–26 "not built", the photos "placeholders", and Telegram as a live channel.
- [x] A short "How it was built" section: grilling sessions, the specs and tickets in `.scratch/`, the glossary, the ADRs, test-first work, and the Golden Set.
- [x] `docs/features.md` and `docs/testing.md` follow the code: no Telegram, the nightly reset, the Golden Set, photo upload, the date picker and the phone entry search.
- [x] The setup wizard and `.env.example` ask only for what the code reads. Drop `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and the `refund.updated` webhook event if nothing uses them.
- [x] `docs/agents/triage-labels.md` gets `done` ("Finished and in `main`").
- [x] Every finished ticket and spec gets `Status: done`: `.scratch/bakery8`, `.scratch/redesign`, and this one's tickets 01–11. Tickets 14–16 of `.scratch/bakery8` were done and removed, so they get `done` too, with their removal comment.
- [x] Every link in the READMEs and in `docs/` resolves to a file in the repo or a live URL.

## Comments

- The README tests are in `src/readme.test.ts`: one Mermaid diagram, WhatsApp dashed, and the required links.
- The demo accounts are public on purpose. Check them on the live site before writing them down.
- The live state on 2026-12-19: voice is on, Stripe test mode is on, Turnstile has a real key, and Google sign-in is off.
- Done on 2026-12-19.
  - `src/readme.test.ts` now checks the first `##` section of each README, the links to the three specs, the Golden Set and `docs/ai-eval.md`, and the local links of every `.md` under `docs/`. `src/scratch.test.ts` checks the statuses.
  - The READMEs have `## For reviewers` (`## Pro hodnotitele`) first. "Getting started" and "What is live today" are gone, and "Run it locally" and "Stripe test cards" are sections of their own.
  - The wizard asks for 3 webhook events and no publishable key; `.env.example` and `docs/features.md` match. `docs/features.md` gained Product photos, the nightly reset and the Golden Set, and `docs/testing.md` the Golden Set, the Staff day screens and the README tests.
  - External links, checked with `curl -sI` on 2026-12-19: github.com and bakery8.vercel.app answer 200. `GET /api/cron/reset` on the live site answers 500 without a header, which is the answer for a missing `CRON_SECRET`, so the secret is probably still not set in Vercel (ticket 12's checklist). `fioapi.fio.cz` is not reachable from this environment.
- Corrected on 2026-12-20: Stripe was not on. The live site shows no card button, and the owner chose to leave card payments off, because QR Platba already covers paying in advance. The READMEs say so under "What is off, and why", the tour pays by QR Platba with Staff's "Simulovat příchozí platbu", and the test cards stay for a setup with the Stripe keys (`src/readme.test.ts` still asks for them).
