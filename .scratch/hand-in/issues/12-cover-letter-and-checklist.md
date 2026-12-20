# 12: Czech cover letter and the owner's checklist

**What to build:** A short Czech cover letter that the owner sends with the link, and a checklist of the checks that only the owner can do before sending it.

**Blocked by:** 11 README and docs for the hand-in

**Status:** done

**Tests first:** none, because these are texts. Check that every link in them works.

- [x] `.scratch/hand-in/cover-letter.cs.md`, in Czech, about 150–250 words:
  - the live demo, the repository, and README.cs.md as the place to start;
  - what to try first;
  - that the demo resets every night;
  - that Telegram was built and then removed, and why, in one sentence;
  - a placeholder for the owner's name instead of a name.
- [x] `.scratch/hand-in/checklist.md` lists the owner's steps, each with how to do it and what "done" looks like:
  - set `CRON_SECRET` in Vercel and redeploy;
  - reset the demo by hand before sending the link;
  - make a Stripe test payment with 4242 4242 4242 4242, then cancel the Reservation and check that the refund appears in Stripe and on the desk;
  - record four voice messages (Czech, Czech mixed with Slovak, Ukrainian, Vietnamese) and check the transcripts;
  - optionally, turn on Google sign-in with an OAuth client through `scripts/setup.sh`;
  - scan a Pickup Code's QR on Výdej with a phone camera;
  - on a phone, add a Product with a photo taken by the camera ("Nahrát vlastní") and check it on the menu; the next reset removes it;
  - open the site on a phone and go through the 10-minute tour from the README.
- [x] Tickets 08 (camera on a real device), 17 (real Google sign-in) and 20 (real voice recordings) of `.scratch/bakery8` get a comment pointing at the checklist. Their unchecked boxes are hand checks.

- Done on 2026-12-19.
  - The cover letter has 190 words. It uses no past-tense verb of the sender, so it reads the same whoever sends it; the name is `[Jméno a příjmení]`.
  - The checklist puts the reset by hand last, just before sending, because the steps before it create data.
  - Its links were checked: the live site, the repository and README.cs.md on GitHub.
- Changed on 2026-12-20, after the owner left two things off on the live site: card payments, as redundant next to QR Platba, and Google sign-in, so that the demo stores no real accounts.
  - The letter's second step views QR Platba instead of paying by card, and a short list names what is built but not in the demo: card payments, Google sign-in and the Telegram bot. It has 226 words.
  - The checklist's steps 2 (a card payment) and 4 (Google) are dropped, with the reasons. Step 1 is ticked: the live reset answers `{"error":"unauthorized"}` without the secret.
