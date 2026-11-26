# 17: Customer sign-in and the trust rule

**What to build:** Customers can sign in on the website with Google, or with Telegram (agreeing to share a verified phone number). Limits then follow the trust rule (ADR 0002):
- Regulars get higher limits without paying;
- Guests stay at the limits for new Customers;
- two No-shows mean every new Reservation needs confirmation.

**Blocked by:** 06 Guest Reservation with a Pickup Code, 13 Phone entry for Staff, 15 Telegram bot: reserve and get the Pickup Code

**Status:** ready-for-agent

**Tests first:**
- table tests for the trust rule at the reservation service;
- ID-token checks with fixed test keys and no network.

This ticket adds the identity fakes.

- [ ] Sign-in works on the production URL with Google (openid, email, profile) and with Telegram (OpenID Connect, phone scope).
- [ ] A Telegram ID token is rejected when it has the wrong issuer, the wrong audience, an expired time or a bad signature. A token without a phone claim gives no verified phone.
- [ ] No-shows count over the last 90 days. Table test at 0, 1, 2 and 3 No-shows: from 2 on, every new Reservation of that identity is "Čeká na potvrzení".
- [ ] A verified identity (Google, Telegram, or a phone number entered by Staff) becomes a Regular once it has a picked-up Reservation and no No-shows in the last 90 days.
- [ ] Regulars may reserve up to 1,000 Kč without paying: 1,000 Kč is confirmed, 1,001 Kč is pending.
- [ ] Guests always get the limits for new Customers. A Guest's No-shows on number X count only against later Guest Reservations with X, never against a signed-in Regular who has X (the ADR 0002 scenario).
- [ ] When two sources verify the same phone number (a Staff call and a Telegram contact), their histories merge. For example, one picked-up Reservation and one No-show end up on one identity.
