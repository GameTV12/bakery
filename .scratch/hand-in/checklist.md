# The owner's checklist before sending the link

The agents could not do these steps: each needs your Vercel or Stripe account, or a real phone. Do them in this order and tick a box when its **Done** holds. The demo resets itself every night once step 1 is done, so whatever the steps create is gone by the morning.

## 1. Turn on the nightly reset

- [ ] **How:**
  1. Take the `CRON_SECRET` from your `.env.local` (`bash scripts/setup.sh` makes one), or make one with `openssl rand -hex 32`.
  2. In Vercel, open the project, then Settings → Environment Variables. Add `CRON_SECRET` for Production with that value, and save.
  3. Deployments → the latest Production deployment → ⋯ → Redeploy. A variable reaches only the deployments made after it.
- **Done:**
  - `curl -s https://bakery8.vercel.app/api/cron/reset` answers `{"error":"unauthorized"}`. On 19 December it answered `{"error":"not_configured"}`.
  - The project's Cron Jobs settings in Vercel list `/api/cron/reset` at `0 2 * * *`.

## 2. A card payment and its refund

- [ ] **How:**
  1. On https://bakery8.vercel.app add a few Products to the Cart and reserve as a Guest. Any valid Czech number will do, such as 777 123 456.
  2. On the confirmation page press "Zaplatit předem kartou" and pay with 4242 4242 4242 4242, any future date and any CVC.
  3. Back on the Reservation's page, press "Zrušit rezervaci".
- **Done:**
  - In Stripe, in test mode, Payments shows the payment as refunded.
  - The Reservation's page says "Platba byla vrácena".
  - On the desk (`/staff`, signed in as `majitel@bakery8.test`), the cancelled Reservation says "Platba vrácena".

## 3. Four voice messages

- [ ] **How:** On a phone, open the AI assistant (`/asistent`), press "Nadiktovat" and say one request in each language:
  - Czech: "Dva rohlíky a jeden chleba, prosím."
  - Czech mixed with Slovak: "Chcel by som dva rohlíky a koláč s mákem."
  - Ukrainian: "Два рогалики і хліб, будь ласка."
  - Vietnamese: "Cho tôi hai bánh mì và một bánh sừng bò."
- **Done:**
  - Each transcript says about what you said, and the cards fit it.
  - The four results are noted under ticket 20 of `.scratch/bakery8`, and its last box is ticked.

## 4. Optional: sign-in with Google

- [ ] **How:**
  1. Run `bash scripts/setup.sh`. Its Google stage walks you through the OAuth client and writes `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to `.env.local`.
  2. Add both to Vercel for Production, and redeploy as in step 1.
- **Done:**
  - The website shows "Přihlásit se přes Google", and signing in on https://bakery8.vercel.app works.
  - Ticket 17's last box in `.scratch/bakery8` is ticked. Its Telegram part went with ADR 0003.
  - The README's "What is off" loses its Google line.

  If you skip this step, the README stays true as it is.

## 5. Scan a Pickup Code with a phone

- [ ] **How:**
  1. On a computer, reserve once more as a Guest, and keep the confirmation page with its QR code open.
  2. On the phone, sign in as Staff, open Výdej, press "Skenovat QR kód", allow the camera and point it at the code.
- **Done:** the phone opens that Reservation, and ticket 08's last box in `.scratch/bakery8` is ticked.

## 6. A Product with a photo from the phone's camera

- [ ] **How:**
  1. On the phone, signed in as the owner, open Nastavení → Výrobky → "Přidat výrobek".
  2. In the photo field press "Nahrát vlastní", take a photo, and check the 4:3 preview.
  3. Fill in the rest and save.
- **Done:** the menu shows the new Product with your photo and without the "ilustrační foto" badge. The next reset removes it.

## 7. The 10-minute tour on a phone

- [ ] **How:** open https://bakery8.vercel.app on a phone and follow "A 10-minute tour" in the README ("Prohlídka na 10 minut" in README.cs.md).
- **Done:** every step works as the README says. If one doesn't, fix the README or the app before you send anything.

## 8. Reset, then send

- [ ] **How:**
  1. Put the demo back with the same reset the cron runs. On Windows, use Git Bash or `curl.exe`:
     ```bash
     curl -s -H "Authorization: Bearer <CRON_SECRET>" https://bakery8.vercel.app/api/cron/reset
     ```
  2. Send `.scratch/hand-in/cover-letter.cs.md`, with your name in place of `[Jméno a příjmení]`.
- **Done:**
  - The reset answers `{"reset":true}`.
  - The desk shows today's Reservations, 6–12 at different hours.
  - The letter is sent.
