# LLM and speech-to-text free tiers research (Bakery take-home)

Checked: 2026-11-26. All prices, limits and terms below were read on that date from the cited pages unless stated otherwise. Items marked **[INFERENCE]** are my own reasoning, not facts from a source. **[NOT FOUND]** means no primary source confirmed it. **[UNVERIFIED]** marks user reports or anything else not confirmed on an official page.

URL note: every `https://ai.google.dev/gemini-api/docs/<page>` URL now returns 301 to `https://aistudio.google.com/docs/<page>`, so Gemini citations use the redirect targets. Many Gemini pages have two variants: the default shows the Interactions API, `?generate-content=true` shows generateContent. Page I could not read: https://aistudio.google.com/rate-limit (redirects to Google sign-in; I did not sign in).

## Key facts

- **Free-tier text models:** `gemini-4-hydrogen`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite` (all stable) and `gemini-3-flash-preview` (preview). Gemini 4 Carbon, Argon and Neon and `gemini-3.1-pro-preview` are paid only. "Gemini 3.5 Flash" existed (GA 19 May 2026) but was deprecated on 8 Oct 2026; calls to it are routed to `gemini-3.6-flash`.
- **Free-tier limits are no longer published.** The official rate-limits page points to AI Studio (sign-in needed). Google staff confirmed a free-tier cut in Dec 2025 and called the free tier best effort. Users on Google's forum report 5 RPM / 250K TPM / 20 RPD for 3.8 Flash and 15 RPM / 250K TPM / 500 RPD for 3.1 Flash-Lite **[UNVERIFIED]**.
- **Biggest blocker, the EEA clause:** the Gemini API terms say "You may use only Paid Services when making API Clients available to users" in the EEA, Switzerland or the UK. A public demo used by reviewers in Czechia therefore needs a project with billing (minimum prepay USD 5). For a developer in the EEA, free-tier prompts get the paid data-use terms (not used to improve products).
- **Structured output:** all current Flash and Flash-Lite models support JSON Schema output (`responseMimeType: "application/json"` + `responseJsonSchema`). Only a subset of JSON Schema is supported, length and uniqueness keywords are silently dropped, and overly complex schemas fail with 400.
- **Audio:** Gemini lists `audio/ogg`, `audio/opus`, `audio/webm`, `audio/aac` and `audio/m4a` (not `audio/mp4`); 32 tokens per second of audio. Gemini 3.5 Transcribe (free tier) lists cs/sk/uk/ru/vi/en and handles code-switching.
- **Paid price for the recommended `gemini-3.5-flash-lite`:** USD 0.30 per 1M input tokens (text, image, video and audio) and USD 2.50 per 1M output tokens.
- **SDKs:** `ai` 7.0.183 and `@ai-sdk/google` 4.0.128. Structured output is now `generateText` + `Output.object()`; `generateObject` has been deprecated since AI SDK 6. `@google/genai` 3.6.1 has been GA since May 2025.
- **Speech-to-text that costs nothing:** Deepgram gives USD 200 credit with no card and no expiry; Nova-3 pre-recorded costs USD 0.0043/min (one language) or 0.0052/min (multilingual), covers all six languages, and accepts OGG/Opus, WebM and MP4. The ElevenLabs Free plan (about 4.5 h of Scribe per month) is non-commercial only and needs attribution.
- **Name:** no "Bakery8" or "Bakery 8" in the Czech business register (ARES) or in web searches. A "Bakery Number Eight" exists in Bristol, UK.

## 1. Gemini models on the free tier

| Model ID | Status | Free tier | Notes |
|---|---|---|---|
| `gemini-4-hydrogen` | Stable, GA 12 Nov 2026 | Yes | Changelog says it is on the free tier. Default thinking `high`, which cannot be turned off |
| `gemini-3.8-flash` | Stable, GA 2 Sep 2026 | Yes | Models page calls it previous-generation; the pricing page calls it the most intelligent Flash model |
| `gemini-3.6-flash` | Stable, GA 21 Jul 2026 | Yes | Calls to `gemini-3.5-flash` are routed here |
| `gemini-3.5-flash-lite` | Stable, GA 21 Jul 2026 | Yes | `gemini-2.5-flash` calls are routed here from 1 Dec 2026 |
| `gemini-3.1-flash-lite` | Stable, GA 7 May 2026 | Yes | |
| `gemini-3-flash-preview` | Preview | Yes | The pricing page calls it legacy |
| `gemini-2.5-flash`, `gemini-2.5-pro` | Deprecated | Yes | Route to 3.5 Flash-Lite and 3.8 Flash respectively on 1 Dec 2026 |
| `gemini-2.5-flash-lite` | Not deprecated, served until further notice | Yes | 2.5 models are limited to users who already used them |
| `gemini-3.5-transcribe` | Stable, GA 26 Aug 2026 | Yes | Dedicated speech-to-text model |
| `gemini-4-carbon`, `gemini-4-argon`, `gemini-4-neon`, `gemini-3.1-pro-preview` | Stable / preview | No | Paid tier only |

Sources: https://aistudio.google.com/docs/models, https://aistudio.google.com/docs/pricing, https://aistudio.google.com/docs/changelog, https://aistudio.google.com/docs/models/gemini-4-hydrogen

- **Gemini 3.5 Flash:** released GA on 19 May 2026, deprecated on 8 Oct 2026, removed from AI Studio, and calls are automatically routed to `gemini-3.6-flash`. It is absent from the current models and pricing pages. Source: changelog.
- **Flash-Lite models:** `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` (stable), and `gemini-2.5-flash-lite` (legacy, existing users only). Shut down: `gemini-3.1-flash-lite-preview` (25 May 2026) and `gemini-2.0-flash-lite` (1 Jun 2026). Media variants: `gemini-3.1-flash-lite-image` and `gemini-3.8-flash-lite-tts`. Sources: models page, changelog.
- Google's models page recommends Gemini 4 Hydrogen or 3.5 Flash-Lite for new projects.
- **Thinking defaults:** 3.5 and 3.1 Flash-Lite default to `minimal`; 3.8 and 3.6 Flash to `medium`; Hydrogen to `high`. Source: https://aistudio.google.com/docs/thinking?generate-content=true. `temperature`, `topP` and `topK` are silently ignored on 3.6 Flash and newer. Source: https://aistudio.google.com/api-reference/generate-content
- `-latest` aliases are swapped to new releases with a 2-week email notice (models page), so pin exact IDs.

## 2. Free-tier rate limits

- The official page has no per-model free-tier table and points to AI Studio for your active limits. The only free-tier row is Gemini Decision 1 (200 RPM / 50,000 TPM / 10,000 RPD); Omni Flash and Genie 4 are not supported on the free tier. Source: https://aistudio.google.com/docs/rate-limits
- **Rules (same page):** limits apply per project, not per API key; RPD resets at midnight Pacific; preview and experimental models are more restricted; the stated limits are not guaranteed. Requests that fail with 4xx or 5xx are not billed but still count against quota. Source: https://aistudio.google.com/docs/billing (FAQ on failed requests)
- **Verification:** some free-tier projects (extra projects, or ones created outside AI Studio) need a phone-based device check, otherwise they get 403 `FREE_TIER_VERIFICATION_REQUIRED`. Source: https://aistudio.google.com/docs/verification
- **History:** an archived copy of the official page from 2 Nov 2025 listed 2.5 Flash at 10 RPM / 250,000 TPM / 250 RPD, 2.5 Flash-Lite at 15 / 250,000 / 1,000 and 2.5 Pro at 2 / 125,000 / 50 (http://web.archive.org/web/20251102084117/https://ai.google.dev/gemini-api/docs/rate-limits). By 16 Dec 2025 the table had been replaced by the AI Studio link (http://web.archive.org/web/20251216092746/https://ai.google.dev/gemini-api/docs/rate-limits).
- **Recent cuts:** on 7 Dec 2025 a Google staff member (Logan Kilpatrick) wrote on Google's developer forum that the free tier had been lowered for some models to free compute for Gemini 3 Pro and Nano Banana Pro. He said it is best effort, unstable and unlikely to persist (https://discuss.ai.google.dev/t/do-they-really-think-we-wouldnt-notice-a-92-free-tier-quota/111262, https://discuss.ai.google.dev/t/gemini-rate-limit-20-rpd/111274). The users in those threads reported Flash dropping from 250 to 20 RPD **[UNVERIFIED]**. In Jan 2026, replying about free use in the AI Studio interface, he said he expected limits to keep falling (https://discuss.ai.google.dev/t/reduced-rate-limits/118210).
- **Current numbers as reported by users from their AI Studio dashboards [UNVERIFIED]:** 3.8 Flash 5 RPM / 250K TPM / 20 RPD (https://discuss.ai.google.dev/t/gemini-3-8-flash-returns-429-despite-available-free-tier-quota/203617, https://discuss.ai.google.dev/t/gemini-3-8-flash-free-tier-20-rpd-is-too-limited-for-practical-evaluation/180609). 3.1 Flash-Lite 15 RPM / 250K TPM / 500 RPD, with 429 errors reported even below those limits (https://discuss.ai.google.dev/t/gemini-3-1-flash-lite-returns-429-resource-exhausted-despite-usage-below-free-tier-limits/202576). 3.5 Flash-Lite and Hydrogen: **[NOT FOUND]**.
- **Review day (150 requests/day, bursts of 5/min) [INFERENCE]:** on 3.8 Flash at 20 RPD it fails after about 20 messages. On 3.1 Flash-Lite at 15 RPM / 500 RPD it fits with about 3x headroom if each message is one call. However, the web chat, staff screen and Telegram bot share one project quota; a separate transcription call would double the count; errors and retries count too; and the limits are neither public nor guaranteed. TPM is not the constraint (about 5 x 5,000 = 25,000 tokens/min). Midnight Pacific is 09:00 in Prague. Verdict: not safe, and not allowed for EEA users anyway (section 3).

## 3. Free-tier terms for a developer in Czechia

Source unless noted: Gemini API Additional Terms of Service, effective 23 Mar 2026, https://aistudio.google.com/docs/terms

- **EU availability:** the Czech Republic, Slovakia, Ukraine and Vietnam are on the available-regions list; Russia is not (https://aistudio.google.com/docs/available-regions). The billing FAQ says both the free tier and the paid tier are available in the EEA, UK and CH (https://aistudio.google.com/docs/billing). The terms allow access only from available regions; this concerns where users are located, not the language they use **[INFERENCE]**.
- **Public demo:** the quote in Key facts applies. The API counts as a Paid Service only when it is called through a Cloud project with an active billing account, so a public demo used by people in the EEA must run on a billing-enabled project. Testing by the developer alone is the case the free tier is meant for **[INFERENCE]**.
- **Data use on unpaid services:** Google may use prompts and responses to improve its products and models, and human reviewers may read and annotate them after the data is disconnected from the account, key and project. The terms tell you not to send sensitive, confidential or personal information.
- **EEA/CH/UK exception:** for users in those regions, the paid-service data-use section applies to all services, including the unpaid API quota. So a Czech developer's free-tier prompts are not used for product improvement. The pricing page still marks free-tier content as used to improve products and does not mention this exception.
- **Eligibility:** you must be 18 or older, and the app must not be aimed at or likely used by minors. The service is for professional or business use, not consumer use. The Prohibited Use Policy applies, and clinical or medical-advice use is banned. AI Studio may ask for age verification on the Google Account (https://aistudio.google.com/docs/troubleshoot-ai-studio).

## 4. Structured output

- **generateContent:** set `responseMimeType: "application/json"` and `responseJsonSchema`. The JS example passes `z.toJSONSchema(schema)` with `@google/genai`. REST also accepts `responseFormat.text.schema`. Output keys follow the schema's key order. Source: https://aistudio.google.com/docs/structured-output?generate-content=true
- **Interactions API:** `response_format: { type: 'text', mime_type: 'application/json', schema }`. Source: https://aistudio.google.com/docs/structured-output
- **`responseSchema`:** the older OpenAPI-subset field no longer appears in the GenerationConfig reference, and the description shown for `responseJsonSchema` there is garbled. Whether `responseSchema` is still accepted: **[NOT FOUND]**. Source: https://aistudio.google.com/api-reference/generate-content
- **Model support:** the support table lists Gemini 4 (all), 3.8 Flash, 3.6 Flash, 3.5 Flash-Lite, 3.1 Flash-Lite and the 2.5 models. The 3 Flash Preview model page also lists structured outputs.
- **Supported keywords:** types string, number, integer, boolean, object, array and null (through type arrays); `title`, `description`, `properties`, `required`, `additionalProperties`, `enum`, `format` (date-time, date, time), `minimum`, `maximum`, `items`, `prefixItems`, `minItems` and `maxItems`. The examples also use `anyOf` and `$defs`/`$ref`.
- **Limits:** `minLength`, `maxLength`, `minProperties`, `maxProperties`, `uniqueItems` and `contains` are removed without an error; this includes Zod's `.min()` on strings. The schema is compiled into a state machine, and a schema that is too large or deep gets 400 `INVALID_ARGUMENT`. Large enums, optional fields and `anyOf` multiply branches; long property names and `minItems`/`maxItems` also add states. Google guarantees valid JSON, not correct values, and advises validating in code.

## 5. Context caching

- **Implicit caching** is on by default for 2.5 and newer models. Minimum input is 4,096 tokens for the Gemini 4 models, 3.8 Flash, 3.6 Flash and 3.1 Pro Preview, and 2,048 for 2.5 Flash and Pro. Minimums for the Flash-Lite models are **[NOT FOUND]**. Put the large shared content first in the prompt. On Gemini 4, a multi-turn request reuses the cache of the whole previous request only if it adds at least 2,050 tokens. Source: https://aistudio.google.com/docs/caching?generate-content=true
- **Explicit caching** is beta (`v1beta`) and generateContent only. It works on Gemini 3 and 2.5 models, not on Gemini 4 or the Interactions API. The default TTL is 1 hour, and billing covers cached tokens plus storage time. The page calls it a paid feature. Same source.
- **On the free tier:** the pricing page lists context caching as a Paid feature. The free-tier caching rows show caching as free for Hydrogen (implicit only), 3.8 Flash, 3.6 Flash and 3 Flash Preview, and as not offered for 3.5 and 3.1 Flash-Lite. Whether explicit caching works on the free tier is **[NOT FOUND]**. Source: https://aistudio.google.com/docs/pricing
- **Paid cache price for 3.5 Flash-Lite:** USD 0.03 per 1M cached tokens plus USD 1.00 per 1M tokens per hour of storage (pricing page).
- **[INFERENCE]** a catalog of 40 to 60 products plus instructions is probably 2,000 to 5,000 tokens, which may fall below the 4,096 threshold; caching is irrelevant at review-day volume.

## 6. Audio input

- **Supported MIME types:** `audio/wav`, `audio/mp3`, `audio/aiff`, `audio/aac`, `audio/ogg`, `audio/flac`, `audio/mpeg`, `audio/m4a`, `audio/l16`, `audio/opus`, `audio/alaw`, `audio/mulaw` and `audio/webm`. `audio/mp4` is not on any of these lists. Sources: https://aistudio.google.com/docs/audio?generate-content=true, https://aistudio.google.com/docs/file-input-methods, and both API references.
  - Telegram voice notes (OGG/Opus): `audio/ogg` is listed.
  - Chrome and Firefox (`audio/webm;codecs=opus`): `audio/webm` is listed. Send it without the `codecs` parameter **[INFERENCE]**, because the AI SDK passes the media type through unchanged (https://github.com/vercel/ai/blob/main/packages/google/src/convert-to-google-messages.ts).
  - Safari (`audio/mp4`, AAC): not listed. M4A is the same MP4 container **[INFERENCE]**, so try labelling it `audio/m4a`, or transcode to another format. Not tested **[UNVERIFIED]**.
- **Size:** the audio page says inline requests are limited to 20 MB in total, while the file-input-methods page says 100 MB per request (50 MB for PDFs). The pages conflict, but 5 to 30 s clips are far below both limits.
- **Length and tokens:** 32 tokens per second (1,920 per minute; a 30 s clip is 960 tokens), at most 9.5 hours per prompt, downsampled to 16 Kbps, and multiple channels merged into one. Source: audio page.
- **Free tier:** the pricing page lists input as free of charge for the free-tier Flash and Flash-Lite models, and the paid input price of 3.5 Flash-Lite explicitly includes audio. `gemini-3.5-transcribe` is also on the free tier. So audio works on the free tier, under the same rate limits **[INFERENCE]**.
- **Quality statements, general models:** the audio page lists transcription and translation as use cases. Its generateContent variant still says real-time transcription is not supported and points to Google Cloud Speech-to-Text. There is no language list or accuracy figure for audio understanding in the Flash models **[NOT FOUND]**.
- **Quality statements, Gemini 3.5 Transcribe:** detects 85+ languages automatically, handles code-switching within and between sentences, and copes with accents and background noise. The table includes cs-CZ, sk-SK, uk-UA, ru-RU, vi-VN and en-US/GB/IN. Language hints improve accuracy, custom vocabulary allows up to 1,000 terms (best results with 100 or fewer), and word timestamps may reduce accuracy. Per-language error rates are not given **[NOT FOUND]**. Paid price is about USD 0.003/min of audio input plus 0.002/min of text output. Sources: https://aistudio.google.com/docs/transcribe, https://aistudio.google.com/docs/models/gemini-3.5-transcribe

## 7. Paid tier

| Model (Standard, USD per 1M tokens) | Input text | Input audio | Output (incl. thinking) | Source |
|---|---|---|---|---|
| `gemini-3.5-flash-lite` | 0.30 | 0.30 | 2.50 | pricing page; Batch/Flex 0.15 in / 1.25 out |
| `gemini-3.1-flash-lite` | 0.25 | 0.50 | 1.50 | pricing page |
| `gemini-3.8-flash` | 0.75 until 31 Dec 2026, then 1.50 | single input price | 3.75, then 7.50 | pricing page |
| `gemini-4-hydrogen` | 1.50 | single input price | 7.50 | pricing page; implicit caching only |
| `gemini-3.5-transcribe` | n/a | 2.00 (about 0.003/min) | 12.00 (about 0.002/min) | transcribe model page |

- **Moving to paid:** in AI Studio, choose "Set up billing" on the project, link a Cloud Billing account, and prepay at least USD 5 (at most USD 5,000). New users default to Prepay. Tier 1 usually applies instantly and has a USD 250 monthly cap; project spend caps are optional and experimental, with about 10 minutes of lag. Prepaid credits expire after 12 months and are not refundable. At a zero balance, every key on that billing account fails with HTTP 402. The USD 300 Google Cloud trial credit cannot pay for Gemini API usage since March 2026. Disabling billing returns a project to the free tier. Sources: https://aistudio.google.com/docs/billing, https://aistudio.google.com/docs/rate-limits
- **Data use on paid:** prompts and responses are not used to improve products and are processed under Google's Data Processing Addendum (terms). They are kept for 55 days for abuse monitoring, and authorized staff may review them (https://aistudio.google.com/docs/usage-policies). Paid projects also keep developer logs by default for Interactions API calls, and for generateContent calls in projects created on or after 26 Oct 2026. They are kept for up to 55 days (adjustable). Turn this off in AI Studio Logs or send `store=false`. Logs are used for training only if you donate them, and the docs say not to donate data from apps available in the EEA (https://aistudio.google.com/docs/logs-policy, changelog 26 Oct 2026).
- **[INFERENCE] cost of the review day on 3.5 Flash-Lite:** 150 requests x (5,000 input + 300 output tokens) comes to about USD 0.34.

## 8. SDKs

- **Versions:** the npm registry shows `ai` 7.0.183 (published 26 Nov 2026) and `@ai-sdk/google` 4.0.128 (https://www.npmjs.com/package/ai, https://www.npmjs.com/package/@ai-sdk/google). AI SDK 7 needs Node 22 or newer and is ESM-only. The provider was renamed from `createGoogleGenerativeAI` to `createGoogle`; the old names still work as deprecated aliases. Source: https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0. The API key goes in `GOOGLE_GENERATIVE_AI_API_KEY` (https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai).
- **Structured output:** `generateText({ model, output: Output.object({ schema }) })`, then read `result.output` (https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data). `generateObject` and `streamObject` were deprecated in AI SDK 6 and will be removed later (https://ai-sdk.dev/docs/migration-guides/migration-guide-6-0). The old generateObject reference URL now redirects to the `Output` reference, and `experimental_output` was removed in v7.
- The Google provider sends `responseMimeType: 'application/json'` plus a sanitized `responseJsonSchema` (https://github.com/vercel/ai/blob/main/packages/google/src/google-language-model.ts). Setting `providerOptions.google.structuredOutputs: false` stops sending the schema, for cases where Google rejects it (provider docs).
- **Audio:** pass a file part `{ type: 'file', data, mediaType: 'audio/ogg' }`. The docs list Google among providers that support file parts (https://ai-sdk.dev/docs/foundations/prompts), and the provider converts the part to `inlineData` with that MIME type (source above). For transcription there is `transcribe({ model: google.transcription('gemini-3.5-transcribe'), audio })` with the options `languageCodes`, `customVocabulary` and `mode` (provider docs).
- **[INFERENCE]** the provider's capability table still lists the deprecated `gemini-3.5-flash` and `gemini-3.7-flash`, so it is not a reliable guide to which models are available.
- **`@google/genai`:** 3.6.1 (18 Nov 2026). It has been GA and Google's recommended library since May 2025; version 3.0.0 (6 Nov 2026) requires Node 22; it covers both the Gemini Developer API and Gemini Enterprise Agent Platform. The legacy `@google/generative-ai` 0.24.1 was deprecated on 30 Nov 2025 and is no longer actively maintained. Sources: https://www.npmjs.com/package/@google/genai, https://aistudio.google.com/docs/libraries, https://www.npmjs.com/package/@google/generative-ai

## 9. Deepgram

- **Signup credit:** USD 200 of free credit on Pay as you go. It does not expire, no credit card is needed, and Deepgram says it covers roughly 43,000 minutes of Nova-3. Source: https://deepgram.com/pricing
- **Nova-3 pre-recorded, Pay as you go:** USD 0.0043/min for one language and 0.0052/min multilingual (Growth plan: 0.0036 and 0.0043). Streaming promo prices are 0.0048 and 0.0058. Billing is per second. Same source (price table and the page's structured price data).
- **Languages:** the Nova-3 multilingual mode (`language=multi`, 55 languages) includes Czech, Slovak, Russian, Ukrainian, Vietnamese and English. Monolingual codes cs, sk, ru, uk, vi and en are also listed. Source: https://developers.deepgram.com/docs/models-languages-overview
- **Code-switching:** `language=multi` on Nova-3, with optional `language_hint` values that bias detection but do not restrict it. Source: https://developers.deepgram.com/docs/multilingual-code-switching. Czech mixed with Slovak is not discussed **[NOT FOUND]**. Both are on the multilingual list, so the mix is covered in principle, but quality is untested.
- **Formats:** MP3, MP4, MP2, AAC, WAV, FLAC, PCM, M4A, Ogg, Opus and WebM, among 100+ formats; Deepgram advises testing new sources. Source: https://developers.deepgram.com/docs/supported-audio-formats
- **Data:** requests can be used in Deepgram's Model Improvement Program unless you send `mip_opt_out=true`; opted-out audio is kept only while it is processed (https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program). Not checked: whether opting out costs extra, and whether Deepgram's terms limit commercial use of the free credit **[NOT FOUND]**.

## 10. ElevenLabs Scribe

- **Free plan:** the API pricing FAQ says Free includes 4.5 hours of Scribe batch and 2.5 hours of realtime per month, while the plan table shows 5 hours for Free/pay-as-you-go. Paid rates are USD 0.20/h for batch (Scribe v3 and v2) and 0.22/h for realtime, billed per second. Source: https://elevenlabs.io/pricing/api. Free-plan credits reset monthly and do not roll over (https://elevenlabs.io/pricing).
- **Commercial use and attribution:** the Terms (updated 9 Oct 2026) allow free users non-commercial use only and require a personal email address for it. They also grant ElevenLabs a licence to use your content to improve its services (https://elevenlabs.io/terms-of-use). The Help Center says the free plan has no commercial licence, and content you publish from it must have "elevenlabs.io" or "11.ai" in the title (https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform).
- **Languages:** Czech, Slovak, Russian, Ukrainian, Vietnamese and English are all in the top accuracy tier (word error rate of 5% or less, in the Scribe v2 table). Scribe v3 batch accepts secondary language codes for mixed-language audio. Source: https://elevenlabs.io/docs/overview/capabilities/speech-to-text
- **Formats:** `audio/aac`, `audio/ogg`, `audio/opus`, `audio/webm`, `audio/mp4`, `audio/x-m4a` and others; files up to 5 GB. Same source.

## 11. Name check: "Bakery8" / "Bakery 8"

- **Czech business register:** ARES is the official register, searched through its REST API at https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/vyhledat. Searches for "Bakery8", "Bakery 8", "Bakery No. 8" and "Bakery Eight" returned 0 results. Of the 56 registered names containing "Bakery", the only one with a digit is "55 bakery s.r.o." (Praha). ARES holds legal company names, not shop brands.
- **Web searches:** no Prague or Czech business with these names turned up; the results were bakeries in the Prague 8 district, such as Eska Karlín.
- **Elsewhere:** "Bakery Number Eight" at 8 Portland Square, Bristol, UK (https://secretbristol.com/bakeries-bristol/, a third-party guide). Search results also showed small Instagram accounts @bakeryeight, @8bakery and @ourbakery8 (Leicester), which I did not open. None of these is well known.
- **Domains (DNS lookup, 26 Nov 2026):** bakery8.cz and bakery8.eu do not exist. bakery8.com is registered but returns HTTP 410.
- Not checked: trademark registers (EUIPO, the Czech ÚPV) **[NOT FOUND]**.

## Implications for the design

(Recommendations based on the facts above, not sourced claims.)

1. **Two Gemini projects:** a free-tier key for solo local development, and a billing-enabled project with a spend cap for the public demo, because of the EEA clause. Keep keys on the server only.
2. **Configurable model:** put the model ID in an env var (default `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite`). Do not use `-latest` aliases; Google is routing and retiring models every few months.
3. **One call per message:** for voice, send the audio inline in the same matching call and have the JSON include `transcript` next to the ranked candidates and quantities. Show the transcript for confirmation. This keeps one request per message on every channel.
4. **Flat schema:** use string product IDs checked on the server rather than a 60-value enum (Google warns that large enums add branching). Prefer nullable fields to optional ones, validate with zod `.parse()`, and never rely on `minLength` or `uniqueItems`.
5. **MIME normalisation:** strip `;codecs=...`, send Telegram voice as `audio/ogg`, and test Safari `audio/mp4` as `audio/m4a`, falling back to transcoding if it fails. Clips stay far under the inline limits.
6. **Errors:** back off on 429 and 503 with capped retries, since failed calls still use quota. Show a friendly "try again" message, and keep the existing per-IP rate limit in front of the endpoint.
7. **Personal data:** send only the request text and the catalog to the model, never customer names or phone numbers. The free-tier terms warn against personal data, and less data also simplifies GDPR.

## Recommendation

- **Model to start with:** `gemini-3.5-flash-lite`. It is stable, Google recommends it for new projects, it supports structured output, audio costs the same as text (USD 0.30 per 1M input tokens), and its default `minimal` thinking keeps latency low. Keep `gemini-3.1-flash-lite` as a drop-in fallback: it is cheaper for text (USD 0.25 in / 1.50 out) and users report a 500 RPD free tier. Avoid `gemini-3.8-flash` on the free tier (reported 20 RPD) and Hydrogen (default `high` thinking, 5x the input price).
- **Is the free tier safe for the review day?** No. The terms require paid services for apps used by people in the EEA, the limits are unpublished and best effort, and Google has cut them without notice before. Instead, link billing, prepay the USD 5 minimum and set a project spend cap; the review day should cost under USD 1 **[INFERENCE]**. No zero-cost Gemini setup is allowed for a public demo used from the EEA. The only free alternative is presenting the demo yourself, for example by screen share, so no app is made available to EEA users **[INFERENCE]**.
- **Speech-to-text that costs nothing:** Deepgram Nova-3 with `language=multi` on the USD 200 signup credit (no card, no expiry). It accepts Telegram OGG/Opus and browser WebM/MP4 as they are and lists all six languages. If the Gemini project is paid anyway, sending audio inline to Gemini is simpler and costs about USD 0.0003 per 30 s clip **[INFERENCE]**. ElevenLabs Free is unsuitable because of its non-commercial and attribution rules.
