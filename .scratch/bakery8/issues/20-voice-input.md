# 20: Voice input

**What to build:** Customers can dictate their requests. Speech is recognised by Deepgram Nova-3.
- On the website, the recognised text lands in the chat input, where the Customer can fix it before sending.
- In Telegram, the Customer sends a voice message, and the bot replies with what it heard plus the cards.

**Blocked by:** 11 AI assistant in the web chat, 14 Telegram bot: find and add Products

**Status:** ready-for-agent

**Tests first:** tests with a fake Deepgram client. This ticket adds the fake.

- [ ] Web: a microphone button records in Chrome, Firefox and Safari (WebM/Opus or MP4) and puts the transcript into the input for editing.
- [ ] Telegram: voice notes (OGG/Opus) are transcribed, and the bot replies "Rozumím: …" together with the cards.
- [ ] Deepgram runs in multilingual mode and is opted out of model improvement.
- [ ] Clips longer than 30 s are rejected before any call to Deepgram.
- [ ] The 6th clip from one IP within a minute returns 429.
- [ ] A few real recordings are checked by hand and the results noted: Czech, Czech mixed with Slovak, Ukrainian and Vietnamese.

## Comments

- From ticket 11: the chat's input is in `src/components/assistant-chat.tsx` (a controlled text input whose value is `text`; `send(text)` posts to `/api/assistant`), so a transcript can go into that input for the Customer to fix before sending. The route limits 30 messages per IP per 10 minutes (`ASSISTANT_LIMIT`, bucket "assistant" in `src/lib/rate-limit.ts`); the limit of 5 clips per minute is a bucket of its own. For Telegram the transcript goes to `answerMessage` as the `text` (see the comment of ticket 14); the engine masks phone numbers, e-mail addresses and introduced names in it.

- From ticket 13: the chat component is shared with the Staff screen: `AssistantChat` takes `endpoint` ("/api/assistant" or "/api/staff/assistant"), `actions` and an optional `draft`, so a transcript that goes into the input reaches both. Staff's messages count in the bucket "staff-assistant" (30 per 10 minutes), the website's in "assistant"; the voice limit of 5 clips per minute is a bucket of its own. Voice on the Staff screen is not part of ticket 13.

- From ticket 14: a voice message is an "other" update in `src/telegram/update.ts` (answered with "text only"). Give it its own kind and hand the transcript to `ask(chat, text)` in `src/telegram/ask.ts`, the one place that asks the assistant (limit, reply, cards, question). The client needs `getFile` and the download.
