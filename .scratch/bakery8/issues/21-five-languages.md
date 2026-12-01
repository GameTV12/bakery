# 21: UI and catalog in five languages

**What to build:** All UI text and the catalog are available in Czech, English, Vietnamese, Ukrainian and Russian. Czech is the source. AI translates everything once, the translations are committed, and the Czech is reviewed.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 08 Pickup at the counter, 09 Bake Plan and 14-day overview, 11 AI assistant in the web chat

**Status:** ready-for-agent

**Tests first:** a locale-completeness test.

- [x] Every UI string exists in all five languages.
- [x] The seeded catalog has names and descriptions in all five languages.
- [x] Browser-language detection and the switcher work on every Customer page.
- [x] Telegram texts follow the user's Telegram language code.
- [x] A Vitest test loads all five locale files and fails on any of these, running in CI:
  - missing or extra keys;
  - empty strings;
  - placeholders that differ from the Czech ones.

## Comments

- From ticket 09 (follow-up): Staff routes are always Czech. The proxy marks them with `STAFF_AREA_HEADER` and `resolveLocale({ staffArea })` returns cs; keep that when the other languages get their own messages.

- From ticket 10: the way to translate Product texts exists, the demo catalog itself is still Czech. `generateProductTexts(model, { name, description })` in `src/catalog/texts.ts` asks the model for name and description in en, vi, uk and ru and for search descriptors in all five languages; `TRANSLATED_LOCALES` (`src/i18n/locale.ts`) is the four languages. The owner's editor stores them in `products.name` / `products.description` (jsonb per language) and `products.search_descriptors`, and edits them by hand; a language counts as "missing" when its name or description is not stored, and the menu then falls back to Czech for that field. The demo seed stores Czech only and resets translations and descriptors on every run, so the demo shows Czech until the owner saves each Product once (or this ticket translates the demo catalog). The UI texts (`messages/*.json`) are still Czech only.

- From ticket 11: the engine's own sentences (the overloaded text, the default question, the notices) are in `messages/cs.json` under `Assistant` (and `Pickup`, for the times) and are written by `assistantTexts(locale, today)` in `src/assistant/texts.ts` with `createTranslator` from the Czech file; the engine calls it with `turn.locale`, the language the model says the Customer wrote in (Slovak is Czech, the page's when it is none of ours), so a Customer who writes English on a Czech page gets English sentences once the files exist. When the other locale files exist it needs to pick them by `locale` (today every language gets the Czech messages, as in `src/i18n/request.ts`). The chat's texts are the same `Assistant` namespace, and the page passes only `Assistant` and `ProductPhoto` to `NextIntlClientProvider`. The instructions to the model (`src/assistant/prompt.ts`) are English and stay one constant: the model answers in the language of the Customer's last message. The demo seed now stores the search descriptors of all 42 Products in five languages from `src/db/demo-descriptors.ts`, so a reseed no longer empties them (the translated names and descriptions are still Czech only until this ticket or the owner's editor adds them). The default question's buttons are the category names in `turn.locale` (`localize(category, locale)`, Czech when it is missing), and the notice that a Product is not available names it in that language too. The cards stay in the page's language.

- From ticket 13: the Staff phone-entry screen has its own namespaces in `messages/cs.json`: `PhoneEntry` and `PhoneAssistant` (the words of the chat that differ from the website's: "rezervace" for "košík"; the page merges `{ ...Assistant, ...PhoneAssistant }` into the `Assistant` namespace for `NextIntlClientProvider`). `planDraft` (`src/phone-entry/plan.ts`) writes Czech sentences with `createTranslator` from the Czech file, like `assistantTexts`; Staff screens stay Czech, so it needs no other language. When the other locale files exist the website's chat still picks its texts by locale, and Staff's stays `DEFAULT_LOCALE`. `Assistant.unauthorized` (a Staff session that has run out) is a new key of the shared chat too.

- From ticket 14: `messages/en.json`, `vi.json`, `uk.json` and `ru.json` exist with the namespaces `Pickup`, `ProductPhoto` and `Telegram`; extend them. `src/i18n/messages.ts` (`sharedMessages`) maps a language to its file and `src/i18n/messages.test.ts` is the completeness test for these namespaces: generalise both. The bot already follows the Telegram language code; `assistantTexts` must pick the language too, and then tests that expect Czech notices change (`src/telegram/languages.test.ts`, the web route's test). `Telegram.overloaded` repeats `Assistant.overloaded` and can go then.

- From ticket 16: `Checkout.telegram` is already in all five `messages/*.json`; in en, vi, uk and ru it is the only key of `Checkout` and nothing reads it yet.

- From ticket 21 (built on 2026-12-01):
  - `messages/*.json` have every key in five languages, Staff's too; Staff screens stay Czech. `messagesFor(locale)` (`src/i18n/messages.ts`, server only) replaces `sharedMessages`. A new key needs all five files: `localeProblems` (`tests/support/messages.ts`) fails otherwise, also on invalid ICU and on a plural without a category of the language.
  - The demo catalog's translations are in `src/db/demo-translations.ts`; a new demo Product or category without one makes the seed throw. They reach a database only with a reseed.
  - The translations were written by the coding agent (the Gateway cannot be called from there) and checked by a second agent pass. No native speaker has read them. The Czech was read by the AI only: three sentences in `cs.json` and three Product descriptions changed.
  - The Customer's pages are the menu and the confirmation page with its own 404, all with the switcher. Any other unknown URL still shows Next's English 404. Stripe's line name and the Turnstile widget follow the page's language; the widget has only run in fakes mode.
  - Not translated on purpose: Staff page titles and the message of the QR Platba.
