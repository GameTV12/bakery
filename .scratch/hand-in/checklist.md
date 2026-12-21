# The owner's checklist before sending the link

The agents could not do these steps: each needs your Vercel account or a real phone. Do them in this order and tick a box when its **Done** holds. The demo resets itself every night once step 1 is done, so whatever the steps create is gone by the morning.

## 1. Turn on the nightly reset

- [x] **How:**
  1. Take the `CRON_SECRET` from your `.env.local` (`bash scripts/setup.sh` makes one), or make one with `openssl rand -hex 32`.
  2. In Vercel, open the project, then Settings → Environment Variables. Add `CRON_SECRET` for Production with that value, and save.
  3. Deployments → the latest Production deployment → ⋯ → Redeploy. A variable reaches only the deployments made after it.
- **Done:**
  - `curl -s https://bakery8.vercel.app/api/cron/reset` answers `{"error":"unauthorized"}`. On 19 December it answered `{"error":"not_configured"}`.
  - The project's Cron Jobs settings in Vercel list `/api/cron/reset` at `0 2 * * *`.

## 2. Dropped: a card payment and its refund

Dropped on 20 December 2026. Card payments stay off on the live site, because they are redundant there: QR Platba already covers paying in advance. The READMEs say so under "What is off, and why", and the tour of step 7 pays by QR Platba instead. Nothing to do here.

## 3. Five voice messages

- [x] **How:** On a phone, open the AI assistant (`/asistent`). The microphone hears the language of the interface (ticket 15 of `.scratch/hand-in`), so before each request switch the language in the header to the one in brackets, then press "Nadiktovat" and say it:
  - Czech (Čeština): "Dva rohlíky a jeden chleba, prosím."
  - Czech mixed with Slovak (Čeština): "Chcel by som dva rohlíky a koláč s mákem."
  - Ukrainian (Українська): "Два рогалики і хліб, будь ласка."
  - Vietnamese (Tiếng Việt): "Cho tôi hai bánh mì và một bánh sừng bò."
  - English with Czech names (English): "Two rohlíky and a makový koláč, please." The English model gets the words of the Czech names of the Products as keyterms (tickets 16 and 17 of `.scratch/hand-in`).
- **Done:**
  - Each transcript says about what you said, and the cards fit it. Done on 2026-12-21 for the first four; the English one stays weak ("makový koláč" as "McAfee Collage"), and the READMEs say so.
  - The results of the first four are noted under ticket 20 of `.scratch/bakery8`, and its last box is ticked. The English one is noted under tickets 16 and 17 of `.scratch/hand-in`.

## 4. Skipped: sign-in with Google

Skipped on 20 December 2026. Google sign-in stays off on the live site: reviewers would sign in with their real accounts, which the nightly reset does not delete, and a new account has the same limit as a Guest anyway. The READMEs say so under "What is off, and why". Ticket 17's last box in `.scratch/bakery8` stays open. Nothing to do here.

## 5. Scan a Pickup Code with a phone

- [x] **How:**
  1. On a computer, reserve once more as a Guest, and keep the confirmation page with its QR code open.
  2. On the phone, sign in as the owner (the Baker sees only the Bake Plan), open Výdej, press "Skenovat QR kód", allow the camera and point it at the code.
- **Done:** the phone opens that Reservation, and ticket 08's camera box in `.scratch/bakery8` is ticked. Done on 2026-12-21 on an Android phone.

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
  2. Send `.scratch/hand-in/cover-letter.cs.md`. Your name is already in it.
- **Done:**
  - The reset answers `{"reset":true}`.
  - The desk shows today's Reservations, 6–12 at different hours.
  - The letter is sent.
