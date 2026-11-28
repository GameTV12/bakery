# 21: UI and catalog in five languages

**What to build:** All UI text and the catalog are available in Czech, English, Vietnamese, Ukrainian and Russian. Czech is the source. AI translates everything once, the translations are committed, and the Czech is reviewed.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 08 Pickup at the counter, 09 Bake Plan and 14-day overview, 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** a locale-completeness test.

- [ ] Every UI string exists in all five languages.
- [ ] The seeded catalog has names and descriptions in all five languages.
- [ ] Browser-language detection and the switcher work on every Customer page.
- [ ] Telegram texts follow the user's Telegram language code.
- [ ] A Vitest test, part of `npm test`, loads all five locale files and fails on any of these:
  - missing or extra keys;
  - empty strings;
  - placeholders that differ from the Czech ones.
