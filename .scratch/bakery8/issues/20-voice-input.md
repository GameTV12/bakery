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
