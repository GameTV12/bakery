# 16: The Czech names of the Products as keyterms for English dictation

**What to build:** A Customer on the English interface says the Products by their Czech names, as the counter and the menu photos show them: "two rohlíky and a koláč". The English model of Deepgram does not know these words. Nova-3 takes a list of words to listen for, Keyterm Prompting, so send it the Czech names of the catalog's Products when the interface is English.

The owner decided on 2026-12-21: English only, and the Czech names only, no translations. For Czech, Vietnamese, Ukrainian and Russian, Keyterm Prompting was not confirmed, and a language without it may answer with an error.

**Blocked by:** 15

**Status:** done

- [x] `/api/voice` gives the speech client the Czech names of every Product of the catalog, in menu order, once each.
- [x] The Deepgram client sends them as `keyterm` parameters only for English, at most 100 (Deepgram's limit). For the other four languages the query stays the four parameters of ticket 15.
- [x] When Deepgram answers 400 to a request with keyterms, the clip is sent once more without them, so a refused list never costs the transcript.
- [x] The fake records the keyterms of each clip.
- [x] `docs/features.md` and `docs/testing.md` say so.

## Comments

- Keyterm Prompting: up to 100 terms, about 500 tokens, on Nova-3 ([Deepgram's Nova-2 and Nova-3 comparison](https://deepgram.com/blog/model-comparison-when-to-use-nova-2-vs-nova-3-for-devs), [the multilingual keyterm post](https://deepgram.com/learn/deepgram-expands-nova-3-with-10-new-languages-and-multilingual-keyterm-prompting)). It costs USD 0.0013 a minute on top of 0.0043 ([pricing](https://deepgram.com/pricing)), all read through a web search on 2026-12-21.
- The 42 demo names are short, the longest four words ("Ořechový chléb s rozinkami"), so they stay well under the token limit. The 400 retry covers a longer catalog.
- Done on 2026-12-21.
  - `src/lib/speech.test.ts` has the keyterm cases: English only, the first 100, duplicates once, none for an empty list, one retry without keyterms after a 400 and none after a 500. They were written together with the code; run against the client of ticket 15, 7 of them fail.
  - `src/app/api/voice/route.test.ts` inserts the catalog out of order and gets the Czech names in menu order, and `[]` without Products.
  - 1,182 tests in 43 files, the typecheck, lint and `e2e/smoke.spec.ts` (23) pass.
  - The hand check is the English phrase of step 3 of the owner's checklist, after the deploy.
- The owner's phone, 2026-12-21: dictation "more or less fine", but in English "koláč" came out as "garage". Ticket 17 sends the single words of the names instead.
