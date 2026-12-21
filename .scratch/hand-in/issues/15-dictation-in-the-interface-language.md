# 15: Dictation in the language of the interface

**What to build:** Dictation sends every clip to Deepgram Nova-3 in multilingual mode (`language=multi` with six language hints), so the model picks the language itself. On the owner's phone on 21 December 2026 it heard Czech as Vietnamese. Send the language of the interface instead, the one the page is shown in, so that Deepgram has nothing to guess.

**Blocked by:** none

**Status:** done

- [x] `/api/voice` takes the language from the request with `resolveLocale`: the `bakery8-locale` cookie of the switcher, else `Accept-Language`, else Czech. It is the rule that chose the language of the page, so nothing new comes from the client.
- [x] The Deepgram request is `model=nova-3&language=<code>&mip_opt_out=true&smart_format=true`, with the code of that language and no `language_hint`.
- [x] One typed table gives each interface language its Deepgram code (cs, en, vi, uk, ru), so a new interface language cannot come without one.
- [x] A Slovak browser gets the Czech interface, and so the Czech model.
- [x] The fake records the language of each clip. The route tests cover the cookie, `Accept-Language`, an invalid cookie, Slovak and the default.
- [x] `docs/features.md`, `docs/testing.md`, both READMEs and step 3 of the owner's checklist say how it works now.

## Comments

- Nova-3 lists cs, en, vi, uk and ru as monolingual languages, with these codes: [Models & languages overview](https://developers.deepgram.com/docs/models-languages-overview), found through a web search on 2026-12-21 (the page itself is outside this session's network). Smart Format applies whatever formatters a language has, punctuation at least, and is no error for any of them.
- One language is also cheaper: USD 0.0043 a minute against 0.0052 for multilingual (`docs/research/llm-and-speech-free-tiers.md`).
- Speech in another language than the interface's will be heard badly. That is the trade: the Customer switches the language first.
- Done on 2026-12-21.
  - The tests: the Deepgram query of each of the five languages (`src/lib/speech.test.ts`), the language reaching the client (`src/voice/transcribe.test.ts`), and the route with the cookie, `Accept-Language`, Slovak, an invalid cookie, a cookie over the header and neither (`src/app/api/voice/route.test.ts`). `src/lib/services.test.ts` gives the fake a language too.
  - 726 tests in 33 files, the typecheck, lint and `e2e/smoke.spec.ts` (23, with the dictation flow) pass.
  - The hand check with real recordings is step 3 of the owner's checklist, after the deploy.
