# 25: Owner insights: unmet requests and AI usage

**What to build:** (Could: build after tickets 01–22.) Two pages for the owner:
- a list of what Customers asked for that the assistant couldn't match ("Co hledali, ale nepečeme"), grouped with counts;
- AI usage: calls, tokens, latency and estimated cost per day and per model.

**Blocked by:** 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** logging tests with the fake model.

- [ ] Requests that ended with no match are logged with their running description and language. Names and phone numbers are never logged, which the tests check.
- [ ] The unmet-requests page groups similar requests and shows how often each was asked for.
- [ ] Every AI call logs the model, tokens, latency and outcome.
- [ ] The AI usage page shows totals per day and per model, with an estimated cost at list prices.
- [ ] The new routes are added to the Staff route-protection test.
