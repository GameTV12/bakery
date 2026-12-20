# 17: Customer sign-in and the trust rule

**What to build:** Customers can sign in on the website with Google, or with Telegram (agreeing to share a verified phone number). Limits then follow the trust rule (ADR 0002):
- Regulars get higher limits without paying;
- Guests stay at the limits for new Customers;
- two No-shows mean every new Reservation needs confirmation.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 13 Phone entry for Staff, 15 Telegram bot: reserve and get the Pickup Code

**Status:** done

**Tests first:**
- table tests for the trust rule at the reservation service;
- ID-token checks with fixed test keys and no network.

This ticket adds the identity fakes.

- [ ] Sign-in works on the production URL with Google (openid, email, profile) and with Telegram (OpenID Connect, phone scope).
- [x] A Telegram ID token is rejected when it has the wrong issuer, the wrong audience, an expired time or a bad signature. A token without a phone claim gives no verified phone.
- [x] No-shows count over the last 90 days. Table test at 0, 1, 2 and 3 No-shows: from 2 on, every new Reservation of that identity is "Čeká na potvrzení".
- [x] A verified identity (Google, Telegram, or a phone number entered by Staff) becomes a Regular once it has a picked-up Reservation and no No-shows in the last 90 days.
- [x] Regulars may reserve up to 1,000 Kč without paying: 1,000 Kč is confirmed, 1,001 Kč is pending.
- [x] Guests always get the limits for new Customers. A Guest's No-shows on number X count only against later Guest Reservations with X, never against a signed-in Regular who has X (the ADR 0002 scenario).
- [x] When two sources verify the same phone number (a Staff call and a Telegram contact), their histories merge. For example, one picked-up Reservation and one No-show end up on one identity.

## Comments

- From ticket 06: the whole trust rule plugs into `decideByLimits(lines)` in `src/reservations/limits.ts`, called from `createReservation` in `src/reservations/service.ts` before anything is written. Today it takes only the lines with prices and uses the Guest constants; give it the Customer (Guest or Regular, recent No-shows) and the payment state, and return confirmed, pending or "call us". `createReservation` stores the phone as E.164 (`normalizePhone`), which is the key for Guest No-shows (ADR 0002). Reservations have no customer or identity column yet.

- From ticket 08: a Reservation counts as picked up (for trust) when its `status` is `picked_up`; `pickUpReservation(db, id)` in `src/reservations/service.ts` sets it when Staff press "Vydáno" at the counter. A No-show is still derived, never stored (`isNoShow`).

- From ticket 10: the limits are in the settings now. `Limits` and `decideByLimits(lines, limits)` are in `src/reservations/limits.ts` (the old `GUEST_LIMITS` is gone), and `loadSettings(db)` in `src/settings/service.ts` reads them (never cached; defaults when there is no row). `createReservation` loads the settings inside its transaction and decides by them. The Regular's ceiling is `regularTotalMinor` (default 100,000 haléřů) and the trust rule is `noShowLimit` No-shows in `noShowDays` days (defaults 2 and 90): both are stored and edited at `/staff/nastaveni/limity`, and nothing reads them yet. Make `decideByLimits` take them into account (a Regular's higher total, "pending" for everyone with that many recent No-shows) and keep reading the limits inside the transaction.

- From ticket 13: `enteredByStaff(channel)` and `phoneVerifiedBy(channel)` are in `src/reservations/channel.ts`. A Reservation with the channel "phone" is entered by Staff: `createReservation` skips `decideByLimits` for it (it is always confirmed, also above the largest limit), and the skip happens before `decideByLimits` is called, so the trust rule (Regular, No-shows, prepayment) never reaches a Staff-entered Reservation. The number of such a Reservation is the verified identity of ADR 0002 ("a phone number that Staff entered after a call"): `DeskReservation.phoneVerifiedBy` is `"staff"` for it, and the desk shows "ověřeno obsluhou". The same number typed by a Guest on the website stays unverified (`null`). When histories are built, a Regular's verified identity from phone entry is that number; a Guest Reservation with it must not count as verified.

- From ticket 15: a Reservation from the bot has the channel "telegram" and `telegramUserId`, and its phone is always the sender's own contact, so both are verified identities. `phoneVerifiedBy` does not know this proof yet. `createReservation` may run inside another transaction (the bot's `reserveCart`), so the trust rule must use the transaction it is given.

- From ticket 16: a Reservation from the Mini App has the channel "web" with a `telegramUserId` (checked init data). So the Telegram account is a verified identity on both channels (the Customer is not a Guest), but the phone is verified only with the channel "telegram". `currentAccount(initData)` in `src/telegram/init-data.ts` gives the account of a request.

- From ticket 17 (built on 2026-12-01):
  - Built. The first box stays open: sign-in has never run against the real Google and Telegram. It needs a deploy with `GOOGLE_CLIENT_ID`/`_SECRET` and `TELEGRAM_LOGIN_CLIENT_ID`/`_SECRET` in Vercel (setup wizard stages 7, 11 and 12). A provider without its keys has no button.
  - The rule: `standingOf` in `src/reservations/trust.ts` gives `{ regular, recentNoShows }`, and `decideByLimits(lines, limits, standing)` decides. An identity is a set of users, Telegram accounts and verified phones that grows until nothing new is found, so histories merge through a shared phone.
  - Sign-in: `src/identity/`. `getCustomer(headers)` is the signed-in Customer (null for Staff). Reservations have `user_id`, and the table `telegram_phones` keeps the phone that a Telegram account shared. Migration 0010.
  - Choices:
    - The piece limit per Product is for new Customers only; a Regular has just the 1,000 Kč ceiling.
    - The Telegram account is the `id` claim of the ID token, not `sub`, because the bot and the Mini App store that number.
    - Accounts are never linked by e-mail, so a Google account with the owner's address does not get into the owner's user. One person who signs in with Google and with Telegram is two identities.
    - In the Mini App the init data wins and the session is ignored.
    - The sign-in buttons need JavaScript (as checkout does): Next would run the fake provider's redirect on the server and lose the cookie.
  - Known limits, left on purpose: a person who signs out is a Guest again with the limits of a new Customer (ADR 0002); a phone number that Telegram gives to somebody else brings its history along.
- ADR 0003 removed the Telegram parts of this ticket: sign-in with Telegram (its provider, keys, button and `telegram_phones`) and the trust paths through Telegram accounts. A verified identity is now a Google account or a phone number that Staff entered. The last version with them is commit fcbe214.
- The open box is a hand check on the production URL. Its Telegram part went with ADR 0003. The Google part is step 4 of the owner's checklist, `.scratch/hand-in/checklist.md`; it is optional, and Google sign-in stays off until the owner does it.
- Skipped on 2026-12-20: the owner left Google sign-in off on the live site (step 4 of the checklist). Reviewers would sign in with their real accounts, which the nightly reset does not delete, and a new account has a Guest's limit anyway. The READMEs say so under "What is off, and why". The open box stays open.
