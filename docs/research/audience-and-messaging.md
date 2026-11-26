# Audience and messaging channels: research notes

Researched 2026-11-26 for the Vinohrady takeaway-bakery reservation assignment. Sources are primary where possible (Czech Statistical Office "ČSÚ", Ministry of the Interior "MV", Telegram and Meta developer docs). Claims are tagged **[FACT]** (stated by the cited source), **[CALC]** (my arithmetic on cited numbers) or **[INFERENCE]** (my judgement, not in a source). Anything not found is stated as "not found". Some web pages were read through an automated summariser; numbers that matter for the design should be re-checked on the source page before they go into a deliverable.

## Key facts

- **Foreigners in Prague, end of 2025: 366,227 people = 26.0% of Prague's population** and 32.4% of all foreigners registered in Czechia (ČSÚ, Základní tendence ... hl. m. Prahy 2025). The candidate's guess of "10-20%" **undercuts** the data; the share was 14.5% in 2016 and 18.6% in 2021 and is now about one in four.
- **Praha 2 (36.4%) and Praha 3 (36.2%) are the two districts with the highest foreigner share in Prague** (end of 2025, same ČSÚ publication). The bakery's catchment (Vinohrady, Praha 2/3) is therefore roughly one-third foreign.
- **Top citizenships in Prague (2025): Ukraine 47.7%, Slovakia 9.1%, Russia 6.5%, Vietnam 4.4%**, then US 2.1%, Kazakhstan 1.9%, China 1.9%, India 1.7%. Temporary-protection holders are counted in the national foreigner total; Prague had 101,648 of them on 31 Dec 2025 (MV).
- **Messengers (Czech population):** WhatsApp 89% and Messenger 78% in a March 2026 ESET/Ipsos online poll (n=1,052); Telegram only 11%. Viber and Signal were not reported in the sources found. So Telegram is a minority channel for the general Czech public.
- **Ukrainian temporary-protection holders in CZ:** Telegram is the most-used channel (47.6%), Viber third (32%) in a 2024 SocioFaktor survey for MV. For Vietnamese and Russian-speaking communities in CZ I found **no credible usage survey**.
- **Telegram Bot API:** free, no business verification, a bot is created by chatting with @BotFather. Webhooks need HTTPS (TLS 1.2+) on ports 443/80/88/8443. Inline keyboards, photo+caption (1024 chars), message editing, voice download (up to 20 MB) and Mini Apps with HMAC-verifiable `initData` are all supported.
- **WhatsApp Business Platform:** needs a Meta business portfolio, a dedicated phone number and a display name; pricing is **per delivered message since 1 July 2025**; templates are needed outside the 24-hour customer-service window; new portfolios may message at most 250 unique users per 24h outside the window until scaled.

---

## 1. Foreigners in Prague

### 1.1 Headline numbers (latest: 31 Dec 2025)

- **[FACT]** 366,227 foreigners were registered in Prague in 2025, i.e. 26.0% of Prague's inhabitants and 32.4% of all foreigners registered in Czechia. Their number grew 97.4% since 2016 (185,480). Share of population: 14.5% (2016), 18.6% (2021), 26.0% (2025). Source: ČSÚ, *Základní tendence demografického, sociálního a ekonomického vývoje hl. m. Prahy 2025*, chapter 1 (data from the Foreign Police Directorate): https://csu.gov.cz/docs/107508/53d63015-3568-3c40-62e8-4840db8c2ac2/330138-26_kap_1_demografie.pdf?version=1.0
- **[FACT]** Prague's total population was 1,407,084 on 31 Dec 2025 (preliminary): https://csu.gov.cz/pha/pohyb-obyvatelstva-v-hl-m-praze-v-roce-2025
- **[CALC]** 366,227 / 1,407,084 = 26.0%, consistent with the ČSÚ statement.
- **[FACT]** The ČSÚ regional release states the same 26.0% as the highest of any region; second place Plzeň region 13.4% (end of 2025, preliminary). It defines foreigners as persons with permanent or long-term residence plus EU citizens with temporary residence, including international-protection holders: https://csu.gov.cz/plk/cizinci-v-plzenskem-kraji-v-roce-2025
- **[FACT]** MV's quarterly migration report for Q4 2025 gives Prague 32.4% of all foreigners with legal residence in Czechia (1,131,197 at 31 Dec 2025): https://archiv.mv.gov.cz/volby/soubor/ctvrtletni-zprava-o-migraci-iv-2025.aspx
- **[FACT]** IPR Praha (city planning institute) reports 345,000 foreigners at end-2022 (about 25%), and Expats.cz, summarising IPR's later study, reports about 354,000 in 2024 and a projection of 615,000 by 2050 (middle scenario): https://iprpraha.cz/page/4377/the-number-of-foreigners-in-prague-continues-to-rise-with-the-majority-coming-from-eastern-europe-they-play-a-crucial-role-in-the-city-s-workforce and https://www.expats.cz/czech-news/article/one-in-four-prague-residents-is-foreign-here-s-how-they-re-changing-the-city (the latter is a secondary source, partly paywalled).

### 1.2 Nationalities in Prague (31 Dec 2025)

Source for percentages: ČSÚ Prague publication above (graph 1.8).

| Citizenship | Share of Prague's foreigners | Approx. persons [CALC: share x 366,227] |
|---|---|---|
| Ukraine | 47.7% (28.2% in 2021) | ~175,000 |
| Slovakia | 9.1% (13.0% in 2021) | ~33,000 |
| Russia | 6.5% (12.0% in 2021) | ~24,000 |
| Vietnam | 4.4% (6.2% in 2021) | ~16,000 |
| United States | 2.1% | ~7,700 |
| Kazakhstan, China | 1.9% each | ~7,000 each |
| India | 1.7% | ~6,200 |
| Other | 24.6% | ~90,000 |

- **[FACT]** EU citizens were 19.7% of Prague's foreigners (27.6% in 2021). The number of non-Ukrainian foreigners still grew by 21,500 between 2021 and 2025 (same source).
- National context, 31 Dec 2025: 1,131,197 foreigners in Czechia; Ukraine 612,953, Slovakia 125,280, Vietnam 69,685, Russia 37,524: https://csu.gov.cz/pocet-cizincu-demograficke-udalosti

### 1.3 Are Ukrainians with temporary protection included?

- **[FACT]** Yes at national level. MV's total of 1,131,197 splits into 394,265 permanent residents, 393,056 on temporary-protection registration, and the rest on other temporary-residence types: MV report above; also https://csu.gov.cz/produkty/jeden-z-deseti-obyvatel-ceska-je-cizinec (end-2024 data: temporary-protection holders counted within temporary residence).
- **[FACT]** On 31 Dec 2025 Prague had **101,648 temporary-protection holders** (largest of any region): MV report above.
- **[INFERENCE]** The Prague 366,227 figure (Foreign Police data) very likely includes them: the Prague share of all foreigners (32.4%) equals MV's own figure, which includes temporary protection. That puts them at about 28% of Prague's foreigners [CALC: 101,648 / 366,227]. The ČSÚ Prague text does not state this explicitly, so treat it as an estimate. Note also that ČSÚ counts people whose protection ended and who did not extend as emigrants (ČSÚ Prague 2025 page above).
- **[FACT]** The EU Temporary Protection mechanism is extended to 4 March 2027; in Czechia about 351,000 holders extended to end of March 2026 (MV report above). The Ukrainian share is therefore politically volatile; reconfirm before relying on it.

### 1.4 Praha 2 / Praha 3 breakdown

- **[FACT]** Share of foreigners in the district population, 2025: **Praha 2 36.4%, Praha 3 36.2%**, Praha-Dolní Měcholupy 35.3% (highest three); lowest Lochkov 8.1%, Kolovraty 9.0%, Křeslice 9.7%. Share rose in 55 of 57 districts since 2021. Source: ČSÚ Prague publication above.
- **Not found:** a 2025 citizenship breakdown *within* Praha 2 or Praha 3. ČSÚ publishes district-by-citizenship tables (spreadsheets; I could not read them), so this is obtainable but I did not obtain it.
- **[FACT, older]** A 2015 analysis ("Česko v datech", reported by Czech media) said Ukrainians and Vietnamese concentrated in Prague 4, Russians in Prague 5 and 6, and that foreigners did not cluster dramatically: https://eurozpravy.cz/domaci/zivot/132903-v-praze-zije-166-tisic-cizincu-dramaticky-se-nekoncentruji-ukazala-analyza (2015 data, a news article rather than an official source). Do not use it as current.

### 1.5 Verdict on "10-20% foreigners in Prague"

- **Undercut.** The official figure is 26.0% for Prague overall (2025) and about 36% for Praha 2 and Praha 3. The guess was roughly right for 2021 (18.6%) but is out of date after the 2022 Ukraine inflow. The national share is about 10.4% (MV, on the Sept 2025 population base), so the "10-20%" guess matches Czechia, not Prague.
- Caveat **[INFERENCE]**: these are residents with registered legal stay. Tourists, short-stay visitors and unregistered EU citizens (who need not register) are not included, so the people actually walking into a Vinohrady shop are probably an even more international mix.

---

## 2. Language communities

### 2.1 Size

All from section 1.2 (ČSÚ, end 2025) unless noted.

- **Ukrainian: about 175,000 citizens in Prague [CALC]**, of whom about 101,600 hold temporary protection (MV). The single largest foreign group in the city.
- **Vietnamese: about 16,000 citizens in Prague [CALC]** (4.4%); 69,685 nationally (ČSÚ/MV). A Czech NGO document notes that official counts understate the community (undated, weak): https://www.jsns.cz/nove-aktivity/v-i-p-vietnamese-important-people-158/jsns_v-i-p-vietnamese-important-people_01_otazky-a-odpovedi.pdf . That many are long-established with Czech-speaking second generation is my **[INFERENCE]**.
- **Russian: about 24,000 citizens in Prague [CALC]** (6.5%), 37,524 nationally. Citizenship is not language: many Ukrainians, Kazakhs (about 7,000, 1.9%) and others speak Russian as a first or second language. **Not found:** any official count of Russian speakers in Prague (the 2021 census has mother-tongue data nationally; I did not retrieve a Prague breakdown). Any estimate of the "Russian-speaking population" is therefore an **[INFERENCE]**.
- Older IPR numbers for end-2022 (Expats.cz relaying IPR): Ukrainians 170,000, Slovaks 31,000, Russians 27,000, Vietnamese 15,000: https://expats.cz/czech-news/article/foreigners-driven-to-prague-mainly-by-work-study-and-urban-environment (secondary source; the same article's claim of 350,000 Ukrainian refugees in Prague is not supported by official data and I disregard it).
- Slovaks (about 33,000) mostly understand Czech **[INFERENCE]**.

### 2.2 Is English the lingua franca for other expats?

- **Not found:** no primary survey measuring which language foreigners in Prague use with each other or with businesses. IPR's 2024 article does not discuss language use (https://iprpraha.cz/page/4377/the-number-of-foreigners-in-prague-continues-to-rise-with-the-majority-coming-from-eastern-europe-they-play-a-crucial-role-in-the-city-s-workforce).
- **[INFERENCE]** English is the likely shared language for Western and Asian expats (US, India, China etc., together under 10% of Prague's foreigners by the table above), while the largest groups (Ukrainian, Russian-speaking, Vietnamese) mostly rely on their own language or Czech. Expats.cz mentions Vinohrady as the stereotype of English-speaking professionals (https://www.expats.cz/czech-news/article/one-in-four-prague-residents-is-foreign-here-s-how-they-re-changing-the-city). Treat "English as the bridge language" as a design hypothesis, not a finding.

---

## 3. Messaging apps in Czechia

### 3.1 General population

| Source (year) | Finding | Quality |
|---|---|---|
| ESET / Ipsos Instant Research, fieldwork 4-6 Mar 2026, n=1,052 Czech respondents | WhatsApp 89%, Facebook Messenger 78%, Instagram 31%, iMessage 13%, Telegram 11%. Viber and Signal not reported. https://zpravy.kurzy.cz/855627-eset-nejvice-si-piseme-pres-whatsapp-zabezpeceni-ale-nevenujeme-pozornost/ | Vendor-commissioned online poll, read via a news page; online app panel, likely skews digital. Good as an indication. |
| DataReportal Digital 2025 Czechia (Jan 2025 data) | Messenger ad reach 4.05 million = 37.9% of population (46.5% of adults 18+). No WhatsApp/Telegram/Viber/Signal figures. https://datareportal.com/reports/digital-2025-czechia | Ad reach, not active users. |
| DataReportal Digital 2026 Czechia (Oct 2025 data) | Messenger ad reach 3.80 million = 35.9%. Facebook 5.00M, Instagram 3.95M. No other messengers. https://datareportal.com/reports/digital-2026-czechia | Same caveat. |
| Sensor Tower, Q3 2025 | Active users in Czechia: WhatsApp about 6.3M to 6.7M over the quarter; Telegram about 1.16M to 1.03M. Period (monthly/weekly) not specified. https://sensortower.com/blog/2025-q3-unified-top-5-social%20networking-units-cz-600b30a6241bc16eb80bb51d | App-analytics estimate; weak definitions. |
| ČSÚ, 2022 | 71% of Czechs aged 16+ sent messages via apps such as Messenger, WhatsApp or Viber (from a search snippet; I did not open the table). https://www.czso.cz/documents/10180/164606768/0620042205.pdf | Official but older and generic. |

- **[CALC/INFERENCE]** Sensor Tower's about 1.0M Telegram users vs 6.7M WhatsApp users puts Telegram at roughly one-sixth of WhatsApp's audience, the same order of magnitude as ESET's 11% vs 89%. Both are estimates.
- **Not found:** Czech penetration for Viber and Signal from a primary survey (STEM/MARK, Median, Nielsen Admosphere results were not surfaced; DataReportal does not publish them). NÚKIB (national cyber security agency) published a 2026 app comparison favouring Signal on security, but I could not find usage statistics in it: https://nukib.gov.cz/download/publikace/analyzy/Analza%20komunikanch%20aplikac_2026.pdf

### 3.2 Ukrainian community

- **[FACT, partly unverified]** SocioFaktor survey for the Czech Ministry of the Interior (financed by UNICEF, published May 2024) of temporary-protection holders: Telegram 47.6% (most-used channel), YouTube 34.8%, Viber 32%, Instagram 30.3%; Facebook 68.6% in another cut. Figures come via a search summary of the summary report https://migrant-integration.ec.europa.eu/system/files/2024-05/MVCR%20INFO%20V%C3%BDzkum_komunika%C4%8Dn%C3%ADch_kan%C3%A1l%C5%AF_shrnut%C3%AD.pdf ; the MV announcement is https://archiv.mv.gov.cz/clanek/vyzkum-ukrajinsti-uprchlici-ziskavaji-od-statu-potrebne-informace-rychle-a-kvalitne-vysledky-resort-vnitra-vyuzije-pro-dalsi-zlepsovani-sluzeb.aspx . **I could not open the full PDF**, so the exact question wording (information sources vs. messengers) and sample size are unverified.
- **[FACT, weak: about 12 interviews]** A Charles University (MINTE project) policy brief found Telegram and Facebook the most used channels among Ukrainian forced migrants and recommended authorities use Telegram, Viber and Facebook: https://iss.fsv.cuni.cz/sites/default/files/uploads/files/Policy%20brief%201_%20How%20the%20Czech%20authorities%20disseminate%20information%20and%20what%20information%20sources%20Ukrainian%20forced%20migrants%20believe.pdf (qualitative, interviews Dec 2022 to Jan 2023).

### 3.3 Russian-speaking community

- **Not found:** any credible Czech survey of Russian speakers' messenger use. **[INFERENCE]** Telegram and WhatsApp are likely common, but I have no Czech-specific source, so this is not evidence.

### 3.4 Vietnamese community

- **Not found:** any Czech-specific survey. Only Vietnam-domestic data: Zalo 87% penetration, Facebook 72%, Messenger 58% (late 2022, in Vietnam): https://theinvestor.vn/facebook-top-popular-social-media-zalo-top-messaging-app-in-vietnam-d3943.html (secondary source, about Vietnam not the diaspora). **[INFERENCE]** The Czech diaspora probably favours Facebook/Messenger and Zalo; Telegram is not indicated anywhere.

### 3.5 Summary

- **[INFERENCE]** For the Czech majority, Messenger and WhatsApp dominate and Telegram is a minority channel. Telegram is strong mainly among Ukrainians (and plausibly Russian speakers), the groups that matter for the multilingual requirement. Vietnamese users are best served by the web UI.

---

## 4. Telegram Bot API (core.telegram.org)

The API page lists versions up to "Bot API 10.5" in its changelog: https://core.telegram.org/bots/api

| Topic | Fact | Source |
|---|---|---|
| Creating a bot | Send `/newbot` to @BotFather, choose a name and a username (5-32 chars, must end in "bot", not changeable), receive a token. | https://core.telegram.org/bots/features |
| Fees / registration | The bot docs mention no creation fee and no business verification. Messaging users is free at normal limits. Telegram takes no fee on payments. | https://core.telegram.org/bots/features , https://core.telegram.org/bots/faq |
| Webhooks | `setWebhook` needs an HTTPS URL; TLS 1.2+; ports **443, 80, 88, 8443** only; IPv4 required; cert CN/SAN must match the host; self-signed allowed if uploaded; optional `secret_token` (1-256 chars, sent in the `X-Telegram-Bot-Api-Secret-Token` header); `max_connections` 1-100 (default 40); non-2xx responses are retried a limited number of times. Source IPs 149.154.160.0/20 and 91.108.4.0/22 (may change). Long polling via `getUpdates` is the alternative. | https://core.telegram.org/bots/webhooks , https://core.telegram.org/bots/api |
| Inline keyboards, callbacks | Inline buttons attach to the bot's message and do not post to the chat. `callback_data` is 1-64 bytes. You should call `answerCallbackQuery` (Telegram monitors bots for unanswered callbacks). | https://core.telegram.org/bots/features , https://core.telegram.org/bots/api |
| Photo + caption | `sendPhoto`: photo at most 10 MB, width+height at most 10000, ratio at most 20; caption 0-1024 characters (after entities parsing). Can reuse a `file_id`. | https://core.telegram.org/bots/api |
| Editing for +/- cards | `editMessageReplyMarkup` (buttons only), `editMessageCaption`, `editMessageMedia` and `editMessageText` exist. Editing one product message per +/- press is my suggested pattern **[INFERENCE]**. | https://core.telegram.org/bots/api |
| `request_contact` | `KeyboardButton.request_contact`: when pressed the user's phone number is sent as a contact; private chats only. The `Contact` object has `phone_number`, `first_name`, optional `user_id`. The docs **do not say the number is verified or that it must be the sender's own**. | https://core.telegram.org/bots/api |
| Voice messages | `Voice` object: `file_id`, `duration`, optional `mime_type`, `file_size`. `getFile` returns a path; bots can download files up to **20 MB**; the link is valid at least 1 hour. The `sendVoice` doc names OGG/Opus (also MP3, M4A) for voice notes, so expect OGG/Opus from clients **[INFERENCE]**. | https://core.telegram.org/bots/api , https://core.telegram.org/bots/faq |
| Uploads | Bots can send files up to 50 MB (may change). | https://core.telegram.org/bots/faq |
| `language_code` | `User.language_code` is an optional IETF tag and may be empty; docs advise falling back to the last known tag or English. | https://core.telegram.org/bots/features , https://core.telegram.org/bots/api |
| Mini Apps | Web apps opened from menu button, keyboard button, or inline button. `Telegram.WebApp.initData` must be validated server-side: secret = HMAC-SHA256(key "WebAppData", message bot token); data-check-string = all fields except `hash`, sorted, `key=value` joined by newlines; compare HMAC-SHA256 hex with `hash`; check `auth_date` for staleness. Third parties can use the Ed25519 `signature` instead. `initData.user` includes `language_code`. Mini Apps have `requestContact` (native consent popup, since Bot API 6.9). Never trust `initDataUnsafe`. | https://core.telegram.org/bots/webapps |
| Login for websites | The current docs describe an OIDC Authorization Code + PKCE flow: register allowed origins/redirect URIs in BotFather, receive client id/secret, verify the `id_token` JWT (issuer `https://oauth.telegram.org`, audience = bot id, RS256 default). Optional `phone` scope (with consent) and `telegram:bot_access` (lets the bot message the user). The older iframe widget with hash verification is archived and I did not read its docs. | https://core.telegram.org/widgets/login |
| Rate limits | About 1 message/second per chat (bursts tolerated, then HTTP 429); 20 messages/minute per group; about 30 messages/second bulk. Paid broadcasts (up to 1,000/s) cost 0.1 Stars per message beyond 30/s and need 100,000 Stars and 100,000 MAU. | https://core.telegram.org/bots/faq |

Notes:
- **[INFERENCE]** `request_contact` returns the number of the Telegram account that pressed the button, which was SMS-verified at sign-up. Nothing in the API docs states this, and a user can forward someone else's contact card as a normal message. A server should accept a contact only when `contact.user_id` equals the sender's id (my recommendation, not documented text).
- **Not found:** any explicit bot-docs statement about anti-spam policy specific to reservation bots.

---

## 5. WhatsApp Business Platform / Cloud API (comparison)

All from developers.facebook.com, read late Nov 2026 via a page summariser; re-check numbers before quoting.

- **Getting started.** A Meta developer account, a Meta business portfolio, a WhatsApp Business Account (WABA) and a phone number; the quick-start offers a test "From" number for trying messages before going live. https://developers.facebook.com/docs/whatsapp/cloud-api/get-started
- **Phone number rules.** The number must be owned by you, include country and area code, receive SMS or voice for the verification code, and a number already used on the normal WhatsApp app must be deleted from it first (a registered Cloud API number cannot also be used with WhatsApp). A display name is required at registration and goes through review (statuses APPROVED / PENDING_REVIEW / DECLINED). https://developers.facebook.com/docs/whatsapp/cloud-api/phone-numbers . The display-name guideline page returned HTTP 404, so the approval rules are **not found**.
- **Business verification.** Not strictly mandatory to start. New business portfolios start with a messaging limit of **250 unique users per rolling 24h outside the customer-service window**; business verification (or 2,000 delivered messages to unique numbers in 30 days with good quality) raises it to 2,000, then automatic scaling to 10,000 / 100,000 / unlimited. https://developers.facebook.com/docs/whatsapp/messaging-limits . Registered numbers per portfolio start at 2 and rise to 20 once verified (phone-numbers page).
- **Pricing model.** Per-message pricing replaced conversation-based pricing on **1 July 2025**; the charge depends on category (marketing, utility, authentication, and since 1 Jul 2026 "Meta Business Agent") and the recipient's country-code market; user-to-business messages are free. The customer-service window itself is not charged. The first 1,000 service messages per business number per month are free; the doc says in-window utility and service messages became charged again from **1 Oct 2026** (utility in the window was free from July 2025). Free-entry-point (click-to-WhatsApp ad) windows up to 7 days make all categories free except Meta Business Agent. https://developers.facebook.com/docs/whatsapp/pricing and https://developers.facebook.com/docs/whatsapp/pricing/updates-to-pricing
- **Czech rate.** Czechia (+420) is in the "Rest of Central & Eastern Europe" rate region; the EUR rates are in downloadable rate cards I could not read, so the **actual price per message is not found**.
- **Templates and 24-hour window.** A customer-service window opens for 24 hours when the user messages you and resets with each new user message. Inside it you can send free-form (non-template) messages; outside it only pre-approved templates (authentication, marketing or utility). Templates must be APPROVED before use; review is automated and "In-Review" can last up to 24 hours. https://developers.facebook.com/docs/whatsapp/pricing and https://developers.facebook.com/docs/whatsapp/message-templates/guidelines
- **Comparison with Telegram** (from sections 4 and 5): Telegram has no verification, no per-message cost, no window, no template approval, no dedicated phone number. WhatsApp needs a dedicated number, display-name review, template approval outside 24h and per-message fees, but has far wider reach among Czechs (section 3).

---

## Implications for the design (my recommendations, not facts)

1. **Treat a multilingual audience as the norm.** With about 36% foreigners in Praha 2/3 and Ukrainians the largest group, the Czech/English/Ukrainian/Russian/Vietnamese UI set is justified by data. Correct the "10-20%" guess in the write-up to "about one in four citywide, about one in three in Praha 2/3".
2. **Language priority (suggested):** Czech, English, Ukrainian, Russian, Vietnamese. Ukrainian is by far the biggest minority (about 175,000 in Prague); Vietnamese is small (about 16,000) but a visible local community. Telegram `language_code` may be empty or just the app language, so let users switch language explicitly and remember the choice.
3. **Web chat as the default, Telegram bot as an opt-in second channel.** Telegram reaches about 11% of Czechs but is the leading channel among Ukrainians (about 48% in the MV survey). It costs nothing and needs no verification. WhatsApp reaches more Czechs but needs a dedicated number, display-name review, template approval and per-message fees; present it as a future option. Vietnamese users are best served by the web UI.
4. **Telegram product cards:** one photo message per product, caption under 1024 characters, inline +/- buttons with compact `callback_data` (under 64 bytes), always answer callbacks, edit caption and markup instead of sending new messages, and stay near 1 message/second per chat.
5. **Phone numbers:** do not treat `request_contact` as proof of identity; compare `contact.user_id` with the sender id, ask for consent in-flow, and let website users type a number manually.
6. **Voice:** accept `voice` updates, download via `getFile` (20 MB limit, far above a short voice note), expect OGG/Opus, add speech-to-text and echo the interpreted request back in text for confirmation.
7. **Webhook deployment:** valid HTTPS certificate on 443 (or 8443), check `X-Telegram-Bot-Api-Secret-Token`, return 2xx fast and process asynchronously, make handlers idempotent on `update_id` because failed deliveries are retried.
8. **Mini App is optional.** If used for a richer cart UI, validate `initData` server-side (HMAC, `auth_date` freshness); an inline-keyboard flow is enough for the assignment.
9. **State the open data gaps** in the rationale: Praha 2/3 citizenship split, Russian-speaker counts, Vietnamese and Russian messenger preferences, Viber/Signal penetration, and the Czech WhatsApp price per message were not found.
