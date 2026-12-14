# 02: Cart page /kosik

**What to build:** The Cart moves from the bottom of the menu to its own page `/kosik`, with the sign-in block, and the header gets the "Košík (n)" nav item.

**Blocked by:** 01 New look, logo and site header

**Status:** ready-for-agent

**Tests first:** update `e2e/reservation.spec.ts` (and the sign-in and Mini App specs where they use the Cart), so a Customer adds a Product on the menu, opens `/kosik` from the header and reserves there.

- [x] `/kosik` shows everything the Cart section shows today: its parts (one box per part, as "Rezervace 1 · zítra"), quantities, pickup times, the contact form, Turnstile, the total and "Rezervovat". It is laid out as in section 4 of the mockup: parts on the left, sign-in and contact on the right, stacked on a phone.
- [x] The sign-in block sits on `/kosik` above the contact form, as "Přihlaste se, nebo pokračujte jako host". Signing in from there returns to `/kosik`.
- [x] The menu no longer shows the Cart. The old floating "Košík (n)" link goes to `/kosik` until ticket 05 replaces it.
- [x] The header shows "Košík" with the piece count badge, marked as current on `/kosik`. On a phone it is in the burger sheet.
- [x] An empty Cart page invites the Customer back to the menu.
- [x] Every new string is in all five languages.

## Comments

- The Cart section today: `src/components/cart-section.tsx`, rendered at the bottom of `src/app/page.tsx` with `state`, `input`, `products`, `locale`, `turnstile` and `prefill`. The floating link points at `#kosik`.
- Cart actions are in `src/cart/actions.ts`, and the Cart state in `src/lib/cart.ts` (a list of parts, each becoming one Reservation). Reserving redirects to `/rezervace/<token>` (`src/reservations/actions.ts`).
- Sign-in: `src/components/customer-sign-in.tsx`. After sign-in, `src/identity/actions.ts` redirects to `/`. Make it return to the page it came from (`/kosik`), and don't redirect to arbitrary URLs.
- Done on 2026-12-14. The page is `src/app/(customer)/kosik/page.tsx`, one box per part in `src/components/cart-part.tsx` (`CartSection` is gone). With one part the box is "Rezervace · zítra", without a number. Each part is still reserved on its own: the right column has the sign-in box and one contact box per part that can be reserved ("Kontaktní údaje · Rezervace N" when there are two or more), each with its total and "Rezervovat". The pickup keeps its day and time selects. Signing in and out always returns to `/kosik` (fixed paths in `src/identity/actions.ts`). The e2e helpers `openCart`, `parts` and `quantity` are in `tests/support/cart-page.ts`.
- Changed by ticket 08 on 2026-12-14: the right column has one contact box for all the parts. One "Rezervovat" reserves every part, or none.
