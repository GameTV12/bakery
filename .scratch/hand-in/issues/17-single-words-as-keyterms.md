# 17: The single words of the names as keyterms

**What to build:** On the owner's phone on 2026-12-21, after tickets 15 and 16, dictation was "more or less fine", but in English "koláč" came out as "garage". The keyterms of ticket 16 are whole names ("Makový koláč", "Tvarohový koláč"), and "koláč" alone is in none of them. Send the single words of the Czech names instead: "koláč", "makový", "rohlík", "chléb"...

The owner chose words over names on 2026-12-21. Words instead of names, not both: the 42 demo names and their 53 words would make 95 keyterms, close to Deepgram's limit of about 500 tokens, and a refused list goes without any keyterms (ticket 16's retry).

**Blocked by:** 16

**Status:** done

- [x] The keyterms are the words of the Czech names of the catalog, split at spaces and hyphens, in lower case, each once, in the order they first come, without words shorter than three letters ("s", "se", "mì").
- [x] The demo catalog gives at most 100 of them (53 on 2026-12-21).
- [x] English only and the 400 retry stay as ticket 16 made them.
- [x] `docs/features.md` and `docs/testing.md` say so.

## Comments

- Lower case, because a keyterm is written as it is given, and the words come in the middle of a sentence: "two rohlíky and a koláč".
- Done on 2026-12-21.
  - `keytermsOf` in `src/voice/keyterms.ts`, with 7 tests in `keyterms.test.ts`, one of them the demo catalog within 100: it gives 53. The route test expects the words of the inserted names in menu order. Both failed before the code.
  - 672 tests in 27 files, the typecheck, lint and `e2e/smoke.spec.ts` (23) pass.
  - The hand check is the English phrase of step 3 of the owner's checklist, after the deploy.
- The owner's phone, 2026-12-21, after the deploy: "makový koláč" in English came out as "McAfee Collage", so the keyterms did not help. The live assistant does not find it either, also with a hint inside the message that it was dictated. Deepgram's mixed-speech mode for English with Czech was proposed; the owner chose to stop here, and the READMEs list it as a known gap.
