# 25: Owner insights: unmet requests and AI usage

**What to build:** (Could: build after tickets 01–22.) Two pages for the owner:
- a list of what Customers asked for that the assistant couldn't match ("Co hledali, ale nepečeme"), grouped with counts;
- AI usage: calls, tokens, latency and estimated cost per day and per model.

**Blocked by:** 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** logging tests with the fake model.

- [x] Requests that ended with no match are logged with their running description and language. Names and phone numbers are never logged, which the tests check.
- [x] The unmet-requests page groups similar requests and shows how often each was asked for.
- [x] Every AI call logs the model, tokens, latency and outcome.
- [x] The AI usage page shows totals per day and per model, with an estimated cost at list prices.
- [x] The new routes are added to the Staff route-protection test.

## Comments

- From ticket 11: the engine logs nothing and stores nothing; the only log line is the error message of a failed model call (`console.error`, never the Customer's text). The hook for a log is `answerMessage` in `src/assistant/engine.ts`: the text is masked inside it (`maskPersonalData` in `src/assistant/privacy.ts`), while the route `src/app/api/assistant/route.ts` (which also knows the locale and the IP) still has the raw text, so a log must hook in the engine and never write the request. A search that found nothing is a `not_found` notice in `Turn.notices` (with the phrase; `no_more` says that everything that matches was refused), and while the request is open it is in `Turn.conversation.requests` (phrase, running description, refused Products). When the assistant gives up after its question, that request is closed and not in `conversation.requests` any more: the notice's phrase is all that is left of it. The state's texts are masked again when a prompt is built. The model call is `model.generate(...)` in `src/lib/model.ts`; it does not return token counts or latency today.
- Built: a request is logged once per streak of misses (new, or open after Products had been shown) and only for `not_found`; `no_more` (all matches refused) is not unmet demand. Groups are by the phrase without case, accents and punctuation. Every model call goes to `model_calls` through `onCall` in `src/lib/model.ts`; cost is an estimate at the list prices in `src/insights/usage.ts`. Pages: `/staff/prehled/poptavka`, `/staff/prehled/ai`.
