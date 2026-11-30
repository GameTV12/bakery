# 21: UI and catalog in five languages

**What to build:** All UI text and the catalog are available in Czech, English, Vietnamese, Ukrainian and Russian. Czech is the source. AI translates everything once, the translations are committed, and the Czech is reviewed.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 08 Pickup at the counter, 09 Bake Plan and 14-day overview, 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** a locale-completeness test.

- [ ] Every UI string exists in all five languages.
- [ ] The seeded catalog has names and descriptions in all five languages.
- [ ] Browser-language detection and the switcher work on every Customer page.
- [ ] Telegram texts follow the user's Telegram language code.
- [ ] A Vitest test loads all five locale files and fails on any of these, running in CI:
  - missing or extra keys;
  - empty strings;
  - placeholders that differ from the Czech ones.

## Comments

- From ticket 09 (follow-up): Staff routes are always Czech. The proxy marks them with `STAFF_AREA_HEADER` and `resolveLocale({ staffArea })` returns cs; keep that when the other languages get their own messages.

- From ticket 10: the way to translate Product texts exists, the demo catalog itself is still Czech. `generateProductTexts(model, { name, description })` in `src/catalog/texts.ts` asks the model for name and description in en, vi, uk and ru and for search descriptors in all five languages; `TRANSLATED_LOCALES` (`src/i18n/locale.ts`) is the four languages. The owner's editor stores them in `products.name` / `products.description` (jsonb per language) and `products.search_descriptors`, and edits them by hand; a language counts as "missing" when its name or description is not stored, and the menu then falls back to Czech for that field. The demo seed stores Czech only and resets translations and descriptors on every run, so the demo shows Czech until the owner saves each Product once (or this ticket translates the demo catalog). The UI texts (`messages/*.json`) are still Czech only.
