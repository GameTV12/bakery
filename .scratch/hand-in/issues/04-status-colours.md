# 04: Status colours on the desk and the Packing List

**What to build:** A Reservation's card on the desk and on the Packing List is tinted by its status, and the status word stays.

**Blocked by:** none

**Status:** ready-for-agent

**Tests first:**
- Unit tests for the status-to-tint map: every derived status (pending, confirmed, picked_up, cancelled, no_show) has its tint, and the Potvrzeno label has its blue.
- A unit test of contrast: `ink` and `muted` on every tint, and the blue label on its tint, reach at least 4.5:1. Read the hex values from `globals.css`, so the test follows the tokens.
- An e2e test: on the desk, a picked-up, a Cancelled, a confirmed, a pending and a No-show card each carry their tint (a `data-status` attribute and the token class, not a screenshot).

- [x] New tokens in `globals.css` and in `DESIGN.md`'s palette table, with their roles:
  - Vyzvednuto (picked up): light green;
  - Zrušeno (Cancelled): light red;
  - Potvrzeno (confirmed): light blue, with a blue label;
  - Čeká na potvrzení (pending): light yellow;
  - Nevyzvednuto (No-show): light grey.
- [x] The whole desk card is tinted, the status word stays, and `opacity-70` on closed cards goes.
- [x] The Packing List's cards are tinted the same way. It shows only open Reservations, so they are yellow or blue.
- [x] Nothing else changes colour. The decline and refund buttons keep their red.
- [x] `DESIGN.md` says where the status tints are used.

## Comments

- The desk card is `reservationCard` in `src/app/staff/page.tsx`. The Packing List card is in `src/app/staff/baleni/page.tsx`. Status labels are `STATUS_LABEL` with the derived status from `src/reservations/status.ts`.
- Starting values to check: green `#E6F2E0`, red `#FBE6E3`, blue `#E3EEF9` with a `#1F5FA8` label, yellow `#FBF1CF`, grey `#EEECEA`. `muted` (`#7A6656`) is close to 4.5:1 on a red this light, so lighten the red if the test says so.
- Done on 2026-12-19:
  - The map is `statusTint` in `src/reservations/status-tint.ts`, and the tokens are `tint-*` in `globals.css`. The starting values passed the contrast test as they were.
  - On the Packing List the status word is now ink, or blue for Potvrzeno, instead of muted.
  - The e2e test is `e2e/desk-colours.spec.ts`. It runs before `staff.spec.ts`, which picks up Karolína's Reservation.
