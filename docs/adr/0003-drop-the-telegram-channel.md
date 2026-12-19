# Drop the Telegram channel before the hand-in

The Telegram bot, its Mini App and sign-in with Telegram were built and tested against fakes (tickets 14–17 and 20), but they never ran against the real Telegram. A reviewer would have to create a bot with BotFather, point its webhook at the site and open Telegram to see any of it. We removed all three before handing the demo in. Customers now reserve on the website, signing in with Google if they like, and Staff enter phone Reservations. Commit fcbe214 has the last version with Telegram.

## Considered Options

- **Keep the code and leave it switched off**, with a note in the README: no work, but a reviewer reads thousands of lines that never run, and the README has to explain a channel nobody can try.
- **Remove the bot and the Mini App, keep sign-in with Telegram**: the sign-in still needs a BotFather bot for its keys, which is the setup we wanted to spare.

## Consequences

- A verified identity (ADR 0002) is now a Google account or a phone number that Staff entered after a call. Google gives no phone number, so two sources never verify the same number, and the merge of their histories no longer happens.
- The spec's stories for Customers in Telegram (35–42) and voice messages in Telegram are out of scope. Voice input stays on the website.
