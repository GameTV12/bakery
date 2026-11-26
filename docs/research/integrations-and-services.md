# Integrations and services research (Bakery take-home)

Checked: 2026-11-26. All prices and limits below were read on that date from the cited pages unless stated otherwise. Items marked **[INFERENCE]** are my own reasoning, not facts from a source. Items marked **[NOT FOUND]** could not be verified from a primary source.

## Key facts

- **Bolt Food / foodora:** no public self-service merchant API found for either. Delivery Hero's POS/Plugin API is aimed at chains and POS providers, needs credentials issued by a local Delivery Hero representative, and direct use is case by case. Bolt Food in Czechia is reached through POS/middleware partners (Deliverect, Poster, Choice, Restimo); I found no Bolt developer docs. So automatic Bolt/foodora quantities are not realistically available without a paid middleware. Practical workaround: manual entry of delivery-platform sales, plus a "reserved for delivery platforms" quota in the plan.
- **SMS OTP in Czechia:** Czech gateways list roughly 0.41 to 0.89 CZK per SMS excl. VAT; Twilio is about USD 0.07 per SMS to Czechia, and its alphanumeric sender ID needs registration for T-Mobile/O2. A Telegram "share contact" button is a free phone-number source for the bot channel.
- **Browser speech recognition:** unreliable as the only option. Per the caniuse page, Chrome/Safari/iOS/Samsung are "partial", Firefox is disabled by default, and Edge is listed as unsupported through v157. Where it is server-based, audio is sent to a web service. Plan on server-side STT.
- **Server STT cost is tiny:** OpenAI about USD 0.003 to 0.006 per minute, ElevenLabs Scribe USD 0.20 per hour (about 0.0033 per minute), Deepgram Nova-3 USD 0.0043 to 0.0052 per minute. Deepgram Nova-3 and ElevenLabs Scribe both list all of cs/sk/uk/ru/vi. Telegram voice notes (OGG/Opus) are accepted by ElevenLabs directly; OpenAI accepts `ogg`.
- **Bot protection:** Cloudflare Turnstile free tier (20 widgets, 10 hostnames, unlimited challenges) works on any host including Vercel. Vercel BotID Basic is free on all plans; Vercel rate limiting is available on Hobby with 1 rule per project.
- **Hobby/Neon:** Vercel Hobby functions max 300 s, cron only once per day (hour-level precision), and the terms say Hobby is for personal or non-commercial use. Neon Free: 1 GB per project, 100 CU-hours per month, scale-to-zero after 5 min with a cold start of a few hundred ms.

## 1. Bolt Food and foodora merchant integrations in Czechia

### foodora (Delivery Hero)

- Delivery Hero's POS integration docs target "chains or POS providers" who want orders delivered to their own POS. Access needs credentials requested by submitting a public PGP key, and the local representative issues them after approval. The plugin you build must be reachable over HTTPS. Source: https://developers.deliveryhero.com/documentation/pos.html (fetched 2026-11-26).
- Architecture: Delivery Hero's middleware pushes orders to a "plugin" that the POS client hosts. Same source.
- Direct flow (using only your own POS instead of the Delivery Hero vendor app) is allowed "on a case by case basis" and needs agreement with a local contact. Same source.
- Availability: vendor-level open/closed is supported. The page did not mention item-level sold-out toggling; the Catalog Import API pushes catalog changes (the older Menu Import API is deprecated). Item-level availability is **[NOT FOUND]** on this page.
- A separate Order Report Service lists accepted/cancelled orders from the last 24 hours, but the page says it is not for order processing. Same source.
- The page did not address single restaurants and mentioned no fees. foodora Czechia's partner page says partners get a tablet with pre-installed software for receiving orders and pausing intake (https://join.foodora.cz/en, seen in search results, not opened in full).
- I found no foodora.cz page listing certified POS partners **[NOT FOUND]**.

### Bolt Food

- No public Bolt Food developer/merchant API documentation found for Czechia **[NOT FOUND]**. The only integrations surfaced were third-party pages describing a Bolt connection: Deliverect (https://www.deliverect.com/en/integrations/bolt), Poster (https://joinposter.com/en/applications/bolt), Choice (https://choiceqr.com/integration-with-bolt/) and Restimo (https://www.restimo.com/en/integrations/bolt-food). These are vendor pages, not Bolt's own docs.
- Deliverect says its Bolt and foodora integrations require subscriptions to both the platform and Deliverect (from search-result summaries of https://www.deliverect.com/en/integrations/bolt and https://www.deliverect.com/de-de/integrations/foodora; pages not fully read).
- Choice says its Bolt/foodora integration uses a STORE ADDRESS ID supplied by the platform and is available on its Smart and Pro plans (https://choiceqr.com/integration-with-bolt/, https://choiceqr.com/integration-with-foodora/).
- Results about "Wolt" (developer.wolt.com) concern a different company and are not relevant to Bolt Food.

### Integration partner cost

- Deliverect's own pricing page (Finland version) shows no tier prices; pricing is custom by location, scale and product, with a quote for enterprise: https://www.deliverect.com/en-fi/pricing. A Czech version returned 404.
- Third-party listings (not official) show roughly EUR 69 per month (Small, about 151 orders/month) and EUR 99 per month (Medium, about 370 orders/month) plus a one-time setup fee. This came from search-result snippets of review sites; treat it as indicative only.
- Poster, Choice and Restimo prices: **[NOT FOUND]**.

### Conclusion

- Can the app automatically know Bolt/foodora order quantities? **Not realistically without a paid, certified middleware** (Deliverect-type) or a POS that already has the integration. **[INFERENCE]** from the facts above: Delivery Hero's access is gated by a local representative and aimed at chains/POS vendors, and Bolt exposes nothing public.
- Practical workaround **[INFERENCE]**: (a) the baker enters delivery-platform sales manually (a quick "sold on Bolt/foodora today" counter per product), or imports the platforms' own sales export if their merchant portals offer one (not verified); (b) reserve a fixed share of each batch for platforms in the production plan; (c) mark items sold out manually in the platform tablet/app.

## 2. SMS one-time passwords in Czechia

| Provider | Price per SMS (checked 2026-11-26) | Registration / sender ID | Source |
|---|---|---|---|
| SMSmanager.cz | 0.89 CZK excl. VAT in the 5,001-10,000 SMS tier (prices valid from 1 June 2025); promo 0.801 CZK. Free account, pay only for sent messages; free test credit of unspecified size | Account free. Shared shortcode or generic text sender works; a custom text sender must be registered with operators for 500 CZK one-time plus 500 CZK per month. IČO requirement not stated | https://www.smsmanager.cz/ceny/ |
| GoSMS (gosms.eu, redirect from gosms.cz) | From 0.41 CZK excl. VAT (calculator: Czech recipient, generic sender, up to 5,000 SMS/month); no activation or monthly fee | Free trial; IČO requirement not stated on the page; custom sender names offered | https://www.gosms.eu/cs/cenik/ |
| Twilio | USD 0.0706 per outbound segment to Czech mobiles (alphanumeric same rate); USD 0.001 fee on failed messages | Alphanumeric sender ID registration required for T-Mobile and O2; unregistered IDs blocked since 14 July 2025; about 3 weeks; domestic long codes supported, short codes not | https://www.twilio.com/en-us/sms/pricing/cz , https://www.twilio.com/en-us/guidelines/cz/sms |
| Twilio sender ID fee | Monthly fee of USD 30 for Czech sender ID registration (from a search-result summary of a Twilio support article, not opened in full) | | https://support.twilio.com/hc/en-us/articles/223133767-International-support-for-Alphanumeric-Sender-ID |
| Twilio Verify | USD 0.05 per successful verification plus the SMS channel fee (search-result summary; the SMS fee quoted was the US one) | | https://www.twilio.com/en-us/user-authentication-identity/pricing/verify |
| SMSbrána.cz | **[NOT FOUND]**: the pages I could fetch showed only a heading ("SMS gateway for business customers"), no prices or terms | | https://www.smsbrana.cz/ |
| Vonage | **[NOT FOUND]**: pages returned HTTP 403 to my fetcher | | https://api.support.vonage.com/hc/en-us/articles/204017703-Czech-Republic-SMS-Features-and-Restrictions |

Notes:
- Czech gateways were about 0.4 to 0.9 CZK per SMS versus roughly 1.6 CZK (USD 0.07) for Twilio. **[INFERENCE]** (currency conversion approximate).
- I could not confirm from primary sources whether any Czech gateway demands an IČO or identity verification. SMSmanager and GoSMS pages say account creation is free and mention no IČO. SMSbrána describes itself as for business customers, which hints at company registration, but that is **[NOT FOUND]** as an explicit rule.

### Free / cheap alternatives for verifying a phone number

- **Telegram contact sharing:** a bot keyboard button with `request_contact` sends the user's phone number as a contact when pressed, in private chats only. Source: https://core.telegram.org/bots/api (KeyboardButton). This gives a free phone number for Telegram-originated orders. It does not verify numbers typed into the web form.
- **Firebase phone auth:** supports test numbers (up to 10, no SMS sent, no quota used), requires reCAPTCHA, and new projects have no SMS regions enabled by default. Quota and price are on a separate page I did not read **[price NOT FOUND]**. Source: https://firebase.google.com/docs/auth/web/phone-auth
- Twilio Verify offers a managed flow but at the per-verification price above.

## 3. Speech-to-text for Czech, Slovak, English, Ukrainian, Russian, Vietnamese

### (a) Browser Web Speech API (SpeechRecognition)

- MDN marks it "limited availability" (not Baseline). Source: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
- Where recognition is server-based, audio is sent to a web service and it does not work offline; `processLocally = true` forces on-device recognition, which needs a downloadable language pack per language. Sources: the same MDN page and https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
- Support per the caniuse page (https://caniuse.com/speech-recognition, read 2026-11-26):

| Browser | Status on caniuse |
|---|---|
| Chrome | Partial from v25 |
| Edge | Listed "not supported" for 79-157 |
| Safari (macOS) | Partial from 14.1 |
| iOS Safari | Partial from 14.5 |
| Firefox | Disabled by default (22+) |
| Samsung Internet | Partial from v4 |

  The Edge entry looks odd given Edge is Chromium-based; I only have the page text, so treat it as unverified. "Partial" is not explained on the page.
- Supported language lists: MDN does not list them; `lang` takes a BCP-47 tag. Whether cs-CZ, sk-SK, uk-UA, ru-RU, vi-VN work per browser/vendor is **[NOT FOUND]** in a primary source.

### (b) Server-side STT APIs

| Service | Price (checked 2026-11-26) | Languages | Formats / limits |
|---|---|---|---|
| OpenAI | Per minute: gpt-transcribe USD 0.0045, gpt-4o-transcribe 0.006, gpt-4o-mini-transcribe 0.003, Whisper 0.006 (https://developers.openai.com/api/docs/pricing) | `whisper-1` covers 98 languages with varying accuracy; the docs page does not explicitly list cs/sk/uk/ru/vi; gpt-transcribe coverage of them not confirmed | flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm; 25 MB per file (https://developers.openai.com/api/docs/guides/speech-to-text). That page marks gpt-4o-transcribe, gpt-4o-mini-transcribe and whisper-1 as deprecated, shutdown 26 Feb 2027, with gpt-transcribe recommended |
| ElevenLabs Scribe | USD 0.20 per hour batch (USD 0.22 realtime); free tier 4.5 h batch; billed per second (https://elevenlabs.io/pricing/api) | Czech, Russian, Slovak, Ukrainian, Vietnamese all listed in the top accuracy tier (https://elevenlabs.io/docs/capabilities/speech-to-text) | AAC, AIFF, OGG, MP3, OPUS, WAV, FLAC, WebM, M4A; 5 GB max |
| Deepgram | Nova-3 monolingual USD 0.0043, multilingual 0.0052, Whisper Large 0.0048 per minute (pay as you go); USD 200 free credit, no card (https://deepgram.com/pricing) | Nova-3: cs, sk, uk, ru, vi supported (https://developers.deepgram.com/docs/models-languages-overview) | Format list not checked **[NOT FOUND]** |
| Google Cloud STT | V2 standard about USD 0.016 per minute for the first 500,000 min; Dynamic Batch about USD 0.003 per minute; chirp listed among standard models (from a search-result summary of https://cloud.google.com/speech-to-text/pricing/; the page is JavaScript-rendered and I could not read the table). Free tier not confirmed | Chirp is multilingual; per-language list not verified **[NOT FOUND]** | Not checked |

- Telegram voice notes: the `sendVoice` docs describe voice messages as OGG files encoded with OPUS, and bots can download files up to 20 MB with `getFile`. Source: https://core.telegram.org/bots/api. ElevenLabs lists OGG and OPUS as accepted; OpenAI lists `ogg`. Whether OpenAI accepts Opus-in-OGG voice notes without conversion is not stated, so test it **[INFERENCE: likely works because the container is OGG]**. Deepgram format support **[NOT FOUND]**.
- Rough cost **[INFERENCE]**: a 15-second voice note costs about USD 0.001 to 0.002 at the above rates.

## 4. Bot and spam protection for a public order form

### Cloudflare Turnstile

- Free plan: up to 20 widgets per account, 10 hostnames per widget, unlimited challenges, 7 days of analytics, branding cannot be removed. Enterprise is "contact sales". Source: https://developers.cloudflare.com/turnstile/plans/
- How it works: a JS widget runs the challenge in the browser and yields a token (up to 2,048 characters); your server must call Cloudflare's Siteverify endpoint to validate it. Tokens expire after 300 seconds and can be validated only once. Source: https://developers.cloudflare.com/turnstile/get-started/
- Works on any host: the docs say it can be used on any site, including ones not proxied through Cloudflare or served by other CDNs. Same source. So it works with Vercel without moving DNS.

### Vercel options (Hobby plan)

- BotID: available on all plans. Basic level is free; Deep Analysis (Kasada-based) is Pro at USD 1 per 1,000 `checkBotId()` calls, so not on Hobby. Source: https://vercel.com/docs/botid (page dated 2026-06-16). Vercel also publishes a comparison guide (https://vercel.com/kb/guide/vercel-botid-vs-cloudflare-turnstile), which I did not read.
- WAF rate limiting: available on all plans; Hobby gets 1 rate-limit rule per project (within 3 custom rules), keyed by IP or JA4, fixed window of 10 s to 10 min, 1,000,000 allowed requests included. Counters are per region. Source: https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting
- DDoS mitigation is on by default on Hobby; WAF IP blocking up to 10 entries. Source: https://vercel.com/docs/plans/hobby

## 5. Vercel Hobby and Neon free tier

### Vercel Hobby (https://vercel.com/docs/plans/hobby, page dated 2026-11-12)

- Included monthly: 1,000,000 function invocations, 4 Active CPU hours, 360 GB-hrs provisioned memory, 100 GB Fast Data Transfer, 1,000,000 CDN requests.
- Function max duration: 300 s default and maximum with fluid compute (https://vercel.com/docs/functions/configuring-functions/duration).
- 100 deployments per day; 200 projects; runtime logs retained 1 hour.
- Cron jobs: Hobby can only run once per day, with timing accuracy within the hour (a 1:00 job may fire any time up to 1:59); more frequent expressions fail the deploy. Source: https://vercel.com/docs/cron-jobs/usage-and-pricing (that page says cron is a legacy feature migrating to "Schedules").
- Exceeding limits: in most cases you must wait 30 days to use that feature again.
- Vercel function cold starts: not documented on the pages I read **[NOT FOUND]**.
- Terms: Vercel's terms say Hobby may only be used for personal or non-commercial use, and do not define "commercial". Vercel may remove Hobby projects with or without notice. Source: https://vercel.com/legal/terms (Section 4). A non-commercial take-home demo fits this wording **[INFERENCE]**; actually taking real orders for a bakery would plausibly count as commercial use **[INFERENCE]**.

### Neon Free (https://neon.com/docs/introduction/plans)

- 1 GB storage per project; 100 CU-hours per project per month (about 400 hours at 0.25 CU); autoscaling up to 2 CU; 10 branches; 100 projects; 5 GB network transfer per month.
- Scale to zero after 5 minutes of inactivity; cannot be disabled on Free.
- Cold start: typically a few hundred milliseconds, excluding network distance. Source: https://neon.com/docs/connect/connection-latency
- Connection limits: not specified on the plans page **[NOT FOUND]**.

## Implications for the design

(Separate from the facts above; these are recommendations, not sourced claims.)

1. **Delivery-platform volume:** treat Bolt/foodora as a manual input. Provide a one-tap "platform sales" counter or daily total per product, and a configurable "platform reserve" share in the production plan. Do not build on an assumed API. State in the write-up that automatic sync needs a paid middleware partner and platform approval.
2. **Phone verification:** do not buy an SMS gateway by default. Options in order of cost: Telegram `request_contact` for bot orders; for the web form, either skip OTP and rely on Turnstile plus rate limiting, or use a Czech gateway (about 0.4 to 0.9 CZK per SMS) behind an adapter. Use a fixed test code in demo mode.
3. **Voice:** use server-side STT as the main path; offer the browser SpeechRecognition button only as progressive enhancement with feature detection, and tell users audio may go to the browser vendor. For the Telegram bot, download the voice note (limit 20 MB) and send it to ElevenLabs Scribe or Deepgram Nova-3 (both explicitly list all required languages) or to OpenAI; cost is negligible. Have the user confirm the transcript before it creates an order.
4. **Spam protection:** Turnstile on the public form (free, host-agnostic) plus the single free Vercel rate-limit rule on the order endpoint; optionally BotID Basic. Validate tokens server-side only.
5. **Hosting:** Hobby fits a demo, but once-a-day, hour-imprecise cron cannot drive time-sensitive jobs (e.g. cutoff reminders). Use a daily cron, trigger work from user requests, or an external scheduler hitting an authenticated endpoint. Expect Neon cold starts of a few hundred ms after 5 idle minutes; add short connection retries. State clearly that the deployment is a non-commercial demo and that real use would need Pro.
6. **Model note:** OpenAI's docs mark gpt-4o-transcribe and whisper-1 as deprecated with shutdown on 26 Feb 2027, so avoid hard-coding them.
