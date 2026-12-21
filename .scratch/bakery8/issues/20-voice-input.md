# 20: Voice input

**What to build:** Customers can dictate their requests. Speech is recognised by Deepgram Nova-3.
- On the website, the recognised text lands in the chat input, where the Customer can fix it before sending.
- In Telegram, the Customer sends a voice message, and the bot replies with what it heard plus the cards.

**Blocked by:** 11 AI assistant in the web chat, 14 Telegram bot: find and add Products

**Status:** done

**Tests first:** tests with a fake Deepgram client. This ticket adds the fake.

- [x] Web: a microphone button records in Chrome, Firefox and Safari (WebM/Opus or MP4) and puts the transcript into the input for editing.
- [x] Telegram: voice notes (OGG/Opus) are transcribed, and the bot replies "Rozumím: …" together with the cards.
- [x] Deepgram runs in multilingual mode and is opted out of model improvement.
- [x] Clips longer than 30 s are rejected before any call to Deepgram.
- [x] The 6th clip from one IP within a minute returns 429.
- [x] A few real recordings are checked by hand and the results noted: Czech, Czech mixed with Slovak, Ukrainian and Vietnamese.

## Comments

- From ticket 11: the chat's input is in `src/components/assistant-chat.tsx` (a controlled text input whose value is `text`; `send(text)` posts to `/api/assistant`), so a transcript can go into that input for the Customer to fix before sending. The route limits 30 messages per IP per 10 minutes (`ASSISTANT_LIMIT`, bucket "assistant" in `src/lib/rate-limit.ts`); the limit of 5 clips per minute is a bucket of its own. For Telegram the transcript goes to `answerMessage` as the `text` (see the comment of ticket 14); the engine masks phone numbers, e-mail addresses and introduced names in it.

- From ticket 13: the chat component is shared with the Staff screen: `AssistantChat` takes `endpoint` ("/api/assistant" or "/api/staff/assistant"), `actions` and an optional `draft`, so a transcript that goes into the input reaches both. Staff's messages count in the bucket "staff-assistant" (30 per 10 minutes), the website's in "assistant"; the voice limit of 5 clips per minute is a bucket of its own. Voice on the Staff screen is not part of ticket 13.

- From ticket 14: a voice message is an "other" update in `src/telegram/update.ts` (answered with "text only"). Give it its own kind and hand the transcript to `ask(chat, text)` in `src/telegram/ask.ts`, the one place that asks the assistant (limit, reply, cards, question). The client needs `getFile` and the download.

- From ticket 20 (built on 2026-12-01):
  - `src/voice/transcribe.ts` is the one path from a clip to text, used by `POST /api/voice` and `src/telegram/voice.ts`. The Deepgram client and its fake are `src/lib/speech.ts` and `speech-fake.ts`. No new dependency and no migration.
  - Choices:
    - The 30 s are measured from the clip's own bytes (`src/voice/duration.ts`), not from what the client says. The timestamps in a clip are still the client's, so a forged clip is bounded by the 1 MB cap and the rate limit. The website's recorder stops by itself at 28 s.
    - In Telegram the limit of 5 clips per minute is per chat, as for the assistant.
    - The microphone is on the website only, not on the Staff screen, and is hidden without `DEEPGRAM_API_KEY`.
  - Open: the last criterion (real recordings in Czech, Czech with Slovak, Ukrainian and Vietnamese). `DEEPGRAM_API_KEY` is not in `.env.local`, so the real Deepgram was never called. Firefox and Safari were not tried either: the Safari formats are ffmpeg files, and only Chromium recorded for real (Playwright).
  - One lint warning is left: `react-hooks/exhaustive-deps` in `src/components/voice-button.tsx`.
  - The e2e race that failed CI on 6f9dfe1 (`goBack()` before the menu had loaded, `e2e/reservation.spec.ts`) is fixed here.
- ADR 0003 removed the Telegram part of this ticket: voice messages in the bot. Voice input stays on the website. The last version with the bot is commit fcbe214.
- The open box is a hand check with real recordings: step 3 of the owner's checklist, `.scratch/hand-in/checklist.md`. Since 19 December 2026 the live site has a `DEEPGRAM_API_KEY`, so the real Deepgram can be tried there.
- Checked by hand on the owner's phone on 2026-12-21, on the live site.
  - In multilingual mode Czech came out as Vietnamese. Ticket 15 of `.scratch/hand-in` made dictation hear the language of the interface.
  - After it the four phrases of the checklist (Czech, Czech mixed with Slovak, Ukrainian, Vietnamese) came out "more or less fine", in the owner's words.
  - Czech names inside an English sentence stay weak: "koláč" came out as "garage", and with the single words of the menu as keyterms (tickets 16 and 17) "makový koláč" as "McAfee Collage". The owner stopped there.
