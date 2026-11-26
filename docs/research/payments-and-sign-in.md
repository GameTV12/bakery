# Payments and sign-in research (Bakery take-home)

Checked: 2026-11-26. All facts below were read on that date from the cited pages unless stated otherwise. Items marked **[INFERENCE]** are my own reasoning, not facts from a source. Items marked **[UNVERIFIED]** could not be confirmed from a primary source. Items marked **[NOT FOUND]** were searched for and not found. "Computed locally" means I ran the IBAN mod-97 and ČNB mod-11 arithmetic myself.

## Key facts

- **QR Platba spec:** the current ČBA standard is version 1.2 (issued 1 June 2021, effective 1 January 2022). The payload header is still `SPD*1.0*`. We need `ACC` (IBAN, max 46 characters including an optional `+BIC`), `AM` (max 10, dot separator, 2 decimals), `CC` (`CZK`), `X-VS` (max 10 digits) and `MSG` (max 60); `PT:IP` requests an instant payment. No source names an official test account, and no source says banking apps must check the IBAN checksum.
- **The spec's own example IBANs pass both checksums** (computed locally), so they may be real accounts. A fictional demo account has to fail every check: IBAN mod-97, Czech mod-11 and an unassigned bank code.
- **Fio API:** free. A 64-character token is created in internet banking (Nastavení → API) with SMS/push authorization; it works 5 minutes later and is valid for at most 180 days. `GET https://fioapi.fio.cz/v1/rest/last/{token}/transactions.json` returns movements since the last download. The limit is one call per token per 30 s (otherwise HTTP 409). The variable symbol is in `column5`. There is no sandbox: testing needs a real account.
- **Stripe:** Czechia is supported, and sandboxes work before business verification. CZK is a two-decimal currency with a 15.00 CZK minimum charge. Hosted Checkout shows Apple Pay with no extra setup and Google Pay once enabled; both can be tested in a sandbox with a real card in the wallet and nothing is charged. A reservation is paid on `checkout.session.completed` (or `checkout.session.async_payment_succeeded` for delayed methods). Verify the signature with the raw body from `await req.text()` and `stripe.webhooks.constructEvent` (default tolerance 300 s).
- **Telegram login has changed:** core.telegram.org now documents an official OpenID Connect flow, "Log In With Telegram" (Authorization Code + PKCE on oauth.telegram.org). Its `phone` scope returns the user's verified phone number with their consent. It returns no email and has no UserInfo endpoint. The legacy widget (docs now archived) returns `id, first_name, last_name, username, photo_url, auth_date, hash` and never a phone number; its docs set no freshness window for `auth_date`.
- **Bot contact sharing:** `request_contact` sends a `Contact` with `phone_number`, `first_name` and optional `last_name`, `user_id`, `vcard`. Telegram's MTProto docs show that the sender cannot set `user_id`; Telegram resolves it from the phone number. So `contact.user_id == from.id` is strong evidence the number is the sender's own Telegram number **[INFERENCE]**. That number may be an anonymous +888 number that cannot receive SMS or calls.
- **Auth library:** Auth.js "is now part of Better Auth" (22 Sep 2025). It still gets security patches, but its own docs "strongly recommend" Better Auth for new projects; Better Auth's latest stable release is v1.7.28. Neither library has an official Telegram provider. A community Better Auth plugin covers the widget, Mini Apps and OIDC.
- **Google with only openid/email/profile:** verification is not mandatory. Per Google's audience page, even an app in "Testing" lets unlisted users sign in with these scopes, with no warning and no 7-day expiry. Brand verification is only needed to show the app's name and logo.

## 1. QR Platba (SPAYD)

### Specification and version

- The standard is ČBA's "Formát pro sdílení platebních údajů v rámci tuzemského platebního styku v CZK prostřednictvím QR kódů", **version 1.2**, issued 1 June 2021, effective 1 January 2022: https://qr-platba.cz/wp-content/uploads/1645-standard-qr-v1-2-cerven-2021.pdf. Version history: 1.0 (Nov 2012); 1.1 (May 2015, added standing orders, direct-debit consent and the payer's own note); 1.2 (instant payment, updated examples, corrections).
- The ČBA-hosted copy (https://cbaonline.cz/upload/1408-standard-qr-kody-leden-2021.pdf) returned "page not found". A search result calls it "Standard ČBA No. 26" **[UNVERIFIED]**. The v1.1 text is at https://qr-platba.cz/wp-content/uploads/QR_platba_standard_CBA.pdf.
- The developer page https://qr-platba.cz/pro-vyvojare/specifikace-formatu/ repeats the field tables but gives no version.

### String format and fields

- Structure: the header `SPD*` (payment order), then the protocol version `1.0*`, then `KEY:VALUE*` pairs. Keys are uppercase `[A-Z-]`, and extension keys start with `X-`. Values must not start or end with whitespace and must not contain `*` (write it as `%2A`). URL encoding is allowed for special characters, and `:` is allowed in values. If a value is longer than its limit, only the first N characters are processed. Source: v1.2 §5.1.
- Character set: v1.2 says any UTF-8 characters are allowed; the qr-platba.cz page says ISO-8859-1 (binary QR mode) plus URL-encoded UTF-8. To get the compact alphanumeric QR mode, use only `0-9`, `A-Z`, space and `$ % * + - . / :`; any other character switches the code to binary mode. Printed codes should use error-correction level M. On a screen, annex 1 advises a side of at least 1 cm.
- Komerční banka's client format (valid from 15 Oct 2021) adds: KB accepts CZK only, `ACC` must be a 24-character IBAN, keys may come in any order, and KB apps read diacritics in the message. Source: https://www.kb.cz/getmedia/35265715-fe8e-4df9-9212-beaf625ba417/Klientsky-format-pro-QR-platbu-v-KB-pdf.pdf

| Key | Required | Max length | Format (v1.2) | Processed by all Czech banks? |
|---|---|---|---|---|
| `ACC` | yes | 46 | IBAN, optionally `+BIC` | yes, one account only |
| `AM` | no | 10 | decimal, dot, max 2 decimals (up to 9 999 999.99) | yes |
| `CC` | no | exactly 3 | ISO 4217, uppercase | yes, but CZK only for domestic payments |
| `X-VS` | no | 10 | integer (variable symbol) | yes |
| `MSG` | no | 60 | allowed characters except `*` | yes |
| `DT` | no | exactly 8 | due date `YYYYMMDD` | yes |
| `X-SS`, `X-KS` | no | 10 each | integer | yes |
| `RN` | no | 35 | payee name | not listed |
| `PT` | no | 3 | `IP` = instant payment "if the bank supports it" | not listed |
| `CRC32` | no | exactly 8 | hex over the canonical string (attributes sorted by key) | not listed |
| `X-ID` / `X-URL` / `X-SELF` | no | 20 / 140 / 60 | payer-side ID / URL / payer's own note | not listed |

Source: v1.2 tables 1–3. Example from v1.2 §5.2.2, with the account replaced: `SPD*1.0*ACC:<IBAN>*AM:555.55*CC:CZK*X-VS:0987654321*PT:IP*MSG:PRISPEVEK NA NADACI`.

### IBAN validation by apps and test accounts

- None of the sources I read (ČBA v1.1 and v1.2, KB's client format, the qr-platba.cz page) says the payer's app must check the IBAN checksum. The standard describes the client checking, authorizing and sending the prefilled order (v1.2 §3). Whether a given app rejects a bad checksum before showing the payment screen is **[UNVERIFIED]**; it can only be settled by testing each app.
- Czech domestic account numbers carry their own weighted mod-11 check (ČNB Decree 169/2011: https://www.cnb.cz/export/sites/cnb/en/legislation/.galleries/decrees/decree_169_2011.pdf). Bank codes come from ČNB's code list (ČKPS version 256, valid from 1 Dec 2026, lowest code 0100): https://www.cnb.cz/cs/platebni-styk/ucty-kody-bank/. The CSV links on that page returned 404, so I read the PDF.
- An official test account is **[NOT FOUND]** in the ČBA standard, on qr-platba.cz or in KB's format. Fio says real testing needs a real account (see §2).
- The example accounts in these documents pass both mod-97 and mod-11 (computed locally): `CZ5855000000001265098001` (bank 5500), `CZ3301000000000002970297` (0100) and `CZ9106000000000000000123` (0600). They may be real accounts, so never reuse them **[INFERENCE]**. Fio's sample `CZ7920100000002400222222` fails both checks.

### The fictional-account plan

The plan is sound only under the conditions below. Risks:
1. No source guarantees that apps reject an invalid account **[UNVERIFIED]**.
2. An app might convert the IBAN into the domestic form and route on that, ignoring the IBAN check digits. If the embedded domestic number were real, money would move **[INFERENCE]**.
3. A made-up number that passes both checksums may belong to someone, as the spec examples show.
4. A valid but nonexistent account at a real bank might be accepted by the payer's bank and returned later. The customer's money would then be out of their account for some days **[INFERENCE]**.
5. Reviewers will see an error in their banking app and may think the demo is broken.

Mitigation: make the account fail all three checks at once, for example `CZ0000000000000012345678`. Computed locally: its mod-97 remainder is 3 (a valid IBAN gives 1), its base-number mod-11 remainder is 7 (valid gives 0), and bank code 0000 is not on ČNB's list. Put a visible "DEMO – fictional account" label next to the code.

## 2. Confirming QR Platba payments automatically

### Fio banka API

- Cost: "The API is free of charge" (https://www.fio.cz/bank-services/internetbanking-api). That page has no token or endpoint details. Everything below comes from the manual, v1.9 of 16 Oct 2025: https://www.fio.cz/docs/cz/API_Bankovnictvi.pdf
- Token: an authorized person goes to internet banking → "Nastavení" → tab "API" and creates a 64-character token. Creation needs strong authorization (SMS or push), and every signatory must approve if the account needs several. The token can be used 5 minutes after authorization. Each token covers one account. Rights are either read-only ("Sledování účtu") or read plus payment orders. Validity must be set and cannot exceed 180 days. With auto-extension switched on, each login to Internetbanking or Smartbanking resets it to 180 days.
- Endpoints (formats include `json`, `xml` and `csv`):
  - `GET https://fioapi.fio.cz/v1/rest/last/{token}/transactions.json` returns movements since the last download. The bank moves the stop mark ("zarážka") automatically whenever the response contains movements; an empty response leaves it unchanged.
  - `.../periods/{token}/{yyyy-mm-dd}/{yyyy-mm-dd}/transactions.{format}` returns a date range.
  - `.../set-last-id/{token}/{id}/` and `.../set-last-date/{token}/{yyyy-mm-dd}/` reset the stop mark.
- Rate limit: a token can be used for one read or write per 30 seconds; otherwise the API returns `409 Conflict`. Other errors: `413` above 50,000 movements; `422` for data older than 90 days unless it was unlocked for 10 minutes with strong authorization; `500` for an invalid or inactive token.
- JSON movement fields (each value is a `{value, name, id}` object or `null`): `column22` movement ID (unique), `column0` date, `column1` amount (negative for outgoing in the examples), `column14` currency, `column2`/`column3` counter-account and bank code, `column10` counter-account name, `column5` VS, `column4` KS, `column6` SS, `column16` message for the payee, `column8` type, `column17` instruction ID. A bank reversal ("storno") gets a new movement ID, the same instruction ID and the opposite sign.
- Matching by VS: the API only returns each movement's VS; the manual defines no matching. Match incoming CZK movements on VS plus amount, and deduplicate on `column22` **[INFERENCE]**.
- No sandbox: "Pro účely reálného testování při vývoji je nutné mít zřízen skutečný účet" ("real testing during development requires a real account"). Fio's developer interface (https://developers.fio.cz) is "for licensed entities only", according to the fio.cz page above.

### Other Czech options (brief)

| Option | What it offers | Cost | Source |
|---|---|---|---|
| KB "API Business" | Basic: data from previous days, updated daily. Plus: several updates a day, 2-year history, balances, batch payments. Pro: immediate data and real-time notifications of account changes | Basic free, Plus 100 CZK/month, Pro 500 CZK/month, plus usage fees from the price list. Needs a paid KB Business tariff and the KB+ app | https://www.kb.cz/cs/kbapi/extra-sluzba-api-business |
| Raiffeisenbank Premium API | Account API for business clients | 500 CZK/month connection fee on all tariffs (a new service in the price-list changes effective 1 Sep 2024; I did not check the current list) | https://rb.cz/attachments/podminky/2024/09/cenik-corp-01092024-zmeny.pdf |
| ČSOB Business Connector | Download of statements and advices and upload of payments via ČSOB CEB (SOAP + REST); sandbox at `testceb-bc.csob.cz`; limit of 300 calls per 10 min per contract and certificate | **[NOT FOUND]** on a ČSOB price list | https://www.csob.cz/documents/10710/15532355/csob-business-connector-implementacni-prirucka.pdf |
| Česká spořitelna | Business account API | **[NOT FOUND]** | |
| PSD2 account-information APIs | Third-party access to account data | Restricted to licensed providers. That PSD2 APIs work this way is my **[INFERENCE]** from Fio's "licensed entities only" interface | https://www.fio.cz/bank-services/internetbanking-api |
| GoCardless Bank Account Data | Aggregator | The page shows no pricing. A banner says GoCardless "is now part of Mollie". Czech coverage **[NOT FOUND]**. A non-official post says new sign-ups are closed **[UNVERIFIED]** | https://gocardless.com/bank-account-data/ |

## 3. Stripe for a Czech merchant

- Czechia: "Czech Republic" is in the global availability list, with no Preview or invite-only label: https://stripe.com/global
- Before business verification: "After creating a Stripe account, you can test Stripe services in a sandbox. To use a service in live mode, verify your business" (https://docs.stripe.com/get-started/account/activate). For new integrations, Stripe advises general sandboxes rather than the test-mode sandbox (https://docs.stripe.com/sandboxes).
- CZK is two-decimal, so amounts are in haléře (15.00 CZK is `1500`). The minimum charge is 15.00 CZK, and CZK has no special-case rules. If a charge is converted to a different settlement currency, that currency's minimum applies. Cards accepted in Czechia: Visa, Mastercard, American Express, JCB, China UnionPay. Source: https://docs.stripe.com/currencies
- Apple Pay: "For Payment Links or hosted Checkout, Apple Pay works with no additional configuration"; domain registration is needed only for Elements or embedded Checkout. To test, use a real card in Apple Wallet with test keys: Stripe "returns a successful test card token", so the card is not charged. Stripe test cards cannot be saved to the wallet. Source: https://docs.stripe.com/apple-pay?platform=web
- Google Pay: enable it in payment-method settings, and "Using Google Pay in Checkout requires no additional code implementation". It needs HTTPS, and integrating it means accepting Google's terms. To test, a real card must be in the wallet for Google Pay to display; then use Stripe test cards through Google's test card suite. The page describes domain registration for domains that show the button; hosted Checkout runs on Stripe's page, so it is likely not needed **[INFERENCE]**. Source: https://docs.stripe.com/google-pay?platform=web
- Test cards: `4242 4242 4242 4242`, and a Czech Visa `4000002030000002` (`pm_card_cz`). For refunds, `4000000000007726` goes pending and then succeeds; `4000000000005126` fails later and sends `refund.failed`. With other test cards, refunds succeed immediately. Source: https://docs.stripe.com/testing
- Refunds through the API: `POST /v1/refunds` with `payment_intent`, plus `amount` for a partial refund. In sandboxes "no real money moves". Stripe's processing fees are not returned. Events: `refund.created`, `refund.updated`, `refund.failed`, `charge.refunded`. Source: https://docs.stripe.com/refunds
- Paid event: "When someone pays you, it creates a `checkout.session.completed` event". Delayed payment methods send `checkout.session.async_payment_succeeded` (or `..._failed`) later. Fulfill when `payment_status` is not `unpaid`. Fulfillment must be idempotent, because it "might be called multiple times, possibly concurrently"; also run it from the success page. Checkout waits up to 10 s for the webhook response before redirecting. Source: https://docs.stripe.com/checkout/fulfillment?ui=full-page
- Next.js App Router: Stripe's troubleshooting table links its working example `examples/webhook-signing/nextjs/app/api/webhooks/route.ts` (https://docs.stripe.com/webhooks/signature). The example reads `await req.text()` and the `stripe-signature` header, calls `stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET)` and returns 400 on failure (https://github.com/stripe/stripe-node/blob/master/examples/webhook-signing/nextjs/app/api/webhooks/route.ts). The body must be the exact UTF-8 string Stripe sent. The default tolerance is 300 s, and `constructEventAsync` exists for async crypto providers (https://github.com/stripe/stripe-node/blob/master/src/Webhooks.ts).
- Delivery: event order is not guaranteed and duplicates happen, so deduplicate on event ID. Live mode retries for up to 3 days; sandboxes retry 3 times over a few hours (https://docs.stripe.com/events/how-events-work). Stripe recommends "thin" events for new integrations, but its Checkout fulfillment guide still uses snapshot events with `constructEvent` (https://docs.stripe.com/events/set-up-events).

## 4. Telegram login on the website

### Legacy Login Widget (docs archived at https://core.telegram.org/widgets/login-legacy)

- Setup: create a bot and "send the /setdomain command to @Botfather to link your website's domain to the bot". The page sets no rules on subdomains, public-suffix hosts, ports or localhost. Whether a `*.vercel.app` host works is **[UNVERIFIED]**; no primary source addresses it. The command links a single domain, so changing Vercel preview URLs would not work **[INFERENCE]**.
- Returned fields (on redirect or in the JS callback): `id, first_name, last_name, username, photo_url, auth_date, hash`. A phone number is never included.
- Verification: join all received fields except `hash` as `key=<value>` lines, sorted alphabetically and separated by `\n`. With `secret_key = SHA256(<bot_token>)`, the data is valid if `hex(HMAC_SHA256(data_check_string, secret_key)) == hash`.
- Freshness: "you can additionally check the auth_date field" (a Unix timestamp), but no window is specified. Choosing a window, for example 5 to 10 minutes, is our decision **[INFERENCE]**.

### New official OIDC flow, "Log In With Telegram" (https://core.telegram.org/bots/telegram-login)

- core.telegram.org/widgets/login now describes "the new OpenID Connect login flow" and says the legacy widget docs are archived. Launch date **[UNVERIFIED]**: I found no dated announcement.
- Endpoints, listed in https://oauth.telegram.org/.well-known/openid-configuration: `/auth`, `/token` and `/.well-known/jwks.json`. The flow is Authorization Code with PKCE (S256 recommended). "Telegram does not currently provide a separate UserInfo endpoint." The discovery document lists `client_secret_basic` and `client_secret_post` for the token endpoint; the guide shows Basic.
- Setup: in @BotFather, open the bot → "Login Widget" to see the Client ID and Client Secret. Register "Allowed URLs" (site origins and redirect URIs; several are allowed). Telegram only uses pre-registered URLs.
- Scopes and claims: `openid` (required: `sub, iss, iat, exp`); `profile` (`id, name, preferred_username, picture`); `phone` (`phone_number`, "User's verified phone number. Requires user consent."); `telegram:bot_access` (lets the bot message the user). There is no email claim. The sample token also contains `phone_number_verified: true` and shows the number as digits without a `+`.
- ID token: signed with RS256 by default; ES256, EdDSA and ES256K are optional, and EdDSA and ES256K reject the `profile` and `phone` scopes. Validate the signature against the JWKS, and check that `iss` is `https://oauth.telegram.org`, `aud` is the bot ID and `exp` has not passed. The JS library options support a `nonce`.
- So yes: a newer official flow exists, and it can return a verified phone number when the user consents.
- A third-party README says a bot can serve either the widget or OIDC, but not both (https://github.com/vcode-sh/better-auth-telegram). Telegram's page does not say this **[UNVERIFIED]**.

## 5. Telegram bot `request_contact`

- `KeyboardButton.request_contact`: "If True, the user's phone number will be sent as a contact when the button is pressed. Available in private chats only." Source: https://core.telegram.org/bots/api (Bot API 10.5, 22 Nov 2026).
- The `Contact` object has `phone_number` (String), `first_name` (String), `last_name` (optional), `user_id` (optional; "may have more than 32 significant bits", so store it as a 64-bit value) and `vcard` (optional). The Bot API does not say the shared contact is verified or that it is the sender's own.
- Does `contact.user_id == message.from.id` prove ownership? Users can send any contact from the attachment menu, not only through the button. In MTProto, the sending client supplies only `phone_number, first_name, last_name, vcard` (https://core.telegram.org/constructor/inputMediaContact). The delivered `user_id` is "User identifier or 0, if the user with the given phone number is not registered" (https://core.telegram.org/constructor/messageMediaContact). So Telegram, not the user, fills `user_id` from the number, and a match with `from.id` means the number is the one registered to the sender's account **[INFERENCE; Telegram does not state this as a guarantee]**. Also reject messages that have `forward_origin` **[INFERENCE]**.
- Caveats: an account can use an anonymous +888 number from Fragment instead of a SIM (https://telegram.org/blog/ultimate-privacy-topics-2-0, 6 Dec 2022), and such numbers "cannot receive regular SMS or phone calls" (https://fragment.com/about). Telegram does not specify the number format, so normalize it to E.164.

## 6. Auth for Next.js App Router

### Auth.js / NextAuth status

- The authjs.dev banner reads: "The Auth.js project is now part of Better Auth." The announcement of 22 Sep 2025 says the Better Auth team now maintains Auth.js and keeps handling security patches and urgent issues. It recommends Better Auth for new projects unless you need stateless sessions without a database (https://better-auth.com/blog/authjs-joins-better-auth).
- The Auth.js migration guide says: "if you're starting a new project … we strongly recommend using Better Auth" (https://authjs.dev/getting-started/migrate-to-better-auth).
- Patches still ship: on 21 Jul 2026 the fixed releases were next-auth 4.24.15, next-auth 5.0.0-beta.32 (v5 is still on the beta channel) and @auth/core 0.41.3 (https://better-auth.com/blog/security-update-july-2026).
- Better Auth's latest stable release is v1.7.28, marked "Latest" on GitHub (dated 24 Nov); v1.8.0 is in beta (https://github.com/better-auth/better-auth/releases). In Next.js (https://www.better-auth.com/docs/integrations/next):
  - Mount `toNextJsHandler(auth)` at `app/api/auth/[...all]/route.ts`.
  - Read the session with `auth.api.getSession({ headers: await headers() })`.
  - Add the `nextCookies()` plugin as the last plugin.
  - `getSessionCookie` in proxy/middleware is only an optimistic check, so validate the session in every protected page or route.

### Google sign-in

- OAuth client: a Google Cloud client of type "Web application". Better Auth's redirect URI is `https://<domain>/api/auth/callback/google`. Set `BETTER_AUTH_URL`, or the callback "may default to localhost" (https://www.better-auth.com/docs/authentication/google).
- Redirect URI rules: HTTPS (localhost is exempt), an exact match, no wildcards, no raw IP addresses, and a TLD on the public suffix list (https://developers.google.com/identity/protocols/oauth2/web-server). Each changing Vercel preview URL would therefore have to be registered separately **[INFERENCE]**.
- User type: "External" serves any Google account. "Internal" needs a Google Cloud Organization and is limited to its members.
- "Testing": at most 100 listed test users, who see a warning, and their authorizations expire 7 days after consent. "The only exception" is a request for name, email and profile only: then "your users do not need to be in the trusted user list, they will not see a warning message, and their authorizations will not expire after 7 days".
- "In production": the app is available to any Google account, but the project "may be subject to verification before its name and logo are displayed". Source for this and the previous bullet: https://support.google.com/cloud/answer/15549945; the 7-day refresh-token rule is also on https://developers.google.com/identity/protocols/oauth2.
- Verification: "If your app utilizes only non-sensitive scopes, it is not mandatory for your app to complete the app verification process". Showing the app name and logo needs "brand verification" (https://support.google.com/cloud/answer/13463073). Brand verification needs Search Console ownership of the authorized domain, a public home page and a privacy policy on the same domain. The automated review takes minutes; a manual one takes 2 to 3 business days (https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification). Whether a `*.vercel.app` host can pass is **[UNVERIFIED]**.
- Warning screens: the "unverified app" screen and its 100-new-user cap apply to sensitive and restricted scopes (https://support.google.com/cloud/answer/7454865). So arbitrary reviewers can sign in, and per the docs see no warning screen. What the consent screen shows instead of an unverified name and logo is **[UNVERIFIED]**; I did not test it live.

### Telegram provider or plugin

- Official provider **[NOT FOUND]**: https://www.better-auth.com/docs/authentication/telegram and https://authjs.dev/getting-started/providers/telegram both return 404.
- Community plugin `better-auth-telegram` (https://github.com/vcode-sh/better-auth-telegram; 110 stars, 79 commits; its npm page returned 403 to my fetcher):
  - It covers the Login Widget, Mini Apps and OIDC (with `phone`), and requires Better Auth `>=1.7.17 <1.8.0`.
  - "Telegram never shares email addresses, but Better Auth requires one", so it stores `<id>@telegram.placeholder.invalid` with `emailVerified: false`.
  - Better Auth's docs say community plugins "are not official or verified by the Better Auth team" (https://www.better-auth.com/docs/plugins/community-plugins; the plugin table on that page did not render for me).
- Without the plugin, use Better Auth's `genericOAuth` with Telegram's `discoveryUrl` (`pkce` defaults to `true`; `authentication: 'basic' | 'post'`, default `'post'`). It needs a custom `getUserInfo`, because Telegram has no UserInfo endpoint, and a placeholder email via `mapProfileToUser`, because a missing email fails with `email_is_missing` (https://www.better-auth.com/docs/plugins/generic-oauth, https://better-auth.com/docs/concepts/oauth).

### Email and password for staff

- Better Auth: set `emailAndPassword: { enabled: true, disableSignUp: true }` (`disableSignUp` defaults to `false`). Passwords are hashed with scrypt by default (Argon2 is possible through custom `hash`/`verify`), and the length limit defaults to 8 to 128 characters (https://www.better-auth.com/docs/authentication/email-password, https://www.better-auth.com/docs/reference/options).
- The admin plugin creates users on the server with `auth.api.createUser({ email, password, name, role })`. It has `admin`/`user` roles, `setRole`, `banUser` and custom access control (https://www.better-auth.com/docs/plugins/admin). Whether `disableSignUp` also blocks admin `createUser` is **[UNVERIFIED]**. Rate limiting is on by default in production, at 100 requests per 10 s window (options page above).
- For comparison, the Auth.js Credentials provider page recommends "a more modern and secure authentication mechanism" where possible. With Credentials you must add password hashing, rate limiting and password reset yourself (https://authjs.dev/getting-started/authentication/credentials).

## Implications for the design

(Separate from the facts above; these are recommendations, not sourced claims.)

1. **QR codes:**
   - Build the SPAYD string on the server: `SPD*1.0*ACC:<demo IBAN>*AM:<0.00>*CC:CZK*X-VS:<reservation VS>*MSG:<uppercase ASCII, max 60>*`, at error-correction level M.
   - Use one demo IBAN that fails mod-97, mod-11 and the bank-code check, and unit-test those three properties and the field limits.
   - Show a "DEMO – fictional account" label and the decoded fields beside the code. Never copy example accounts from the specs.
2. **Payment confirmation behind an adapter:**
   - Define a `BankFeed` interface with two implementations: `FioBankFeed` (real; read-only token in an env var) and `SimulatedBankFeed` (demo; staff press "simulate incoming payment"). Both feed the same matcher.
   - Matching: incoming CZK movements by VS plus amount, deduplicated on movement ID. Send missing VS or wrong amounts to a manual-review queue.
   - `last` advances the stop mark on every read that returns movements. Store raw movements before matching, or poll `periods` with idempotent upserts.
   - Respect the one call per 30 s limit. On Vercel Hobby, poll on demand or from an external scheduler, not Vercel cron. Plan for the 180-day token renewal.
3. **Card prepayment:**
   - Use hosted Stripe Checkout in CZK, and hide card prepayment for totals below 15.00 CZK.
   - Put the webhook in `app/api/stripe/webhook/route.ts` on the Node runtime, using `await req.text()` and `constructEvent`. Store processed event IDs.
   - Fulfill idempotently on `checkout.session.completed` and `..._async_payment_succeeded`, and from the success page.
   - Cancel through `refunds.create` and record the `refund.*` events. Demo with a sandbox, the test cards (including `4000002030000002`) and the Stripe CLI.
4. **Auth library:** use Better Auth, not Auth.js. Limit Google to `openid email profile`, and set the consent screen to "In production" without a logo: then no verification is needed and no test-user list applies. Register only the stable production domain and localhost as redirect URIs.
5. **Telegram on the website:**
   - Prefer the new OIDC flow: it is standard, signed, and can return a verified phone number with consent.
   - Use either `better-auth-telegram` pinned to one version after reviewing its code, or `genericOAuth` with a custom `getUserInfo`.
   - Use placeholder `.invalid` emails and never send mail to them.
   - Use a separate bot for website login and for reservations until the "one flow per bot" claim is checked. Keep the legacy HMAC check only as a fallback, with an `auth_date` window.
6. **Telegram bot phone:** accept a shared contact only if `contact.user_id === message.from.id` and the message has no `forward_origin`. Normalize the number to E.164, store it as "verified by Telegram, may not receive SMS", and flag +888 numbers for staff.
7. **Staff login:** Better Auth email and password with `disableSignUp: true`, plus the admin plugin. Create demo staff accounts with a seed script that reads the demo credentials from the seed or example-config file. Add a stricter rate-limit rule for sign-in.
