# 01: Setup wizard for accounts and keys

**What to build:** An interactive terminal wizard that walks the developer through every outside account the app needs and stores the keys in a local env file that git ignores. It explains each step in plain words and skips anything already configured. Keep it simple: a guided checklist with prompts, no automation of third-party dashboards.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Covers the following services:
  - Vercel:
    - signing in the CLI (`vercel login`) and linking this repo to a Vercel project (`vercel link`), so later tickets can deploy;
    - adding a payment method to the team for the free AI Gateway credit, with a warning never to buy Gateway credits;
  - Neon;
  - Telegram (BotFather token, webhook secret, Login client ID and secret, allowed URLs);
  - Cloudflare Turnstile;
  - Stripe sandbox (keys and webhook secret);
  - Google OAuth client (basic scopes, consent screen in production);
  - Deepgram.
- [x] Generates local secrets, such as the auth secret, by itself.
- [x] Writes the values to a git-ignored local env file, and commits an example file with the same keys and empty values.
- [x] Re-running fills in missing values without overwriting existing ones.
- [x] Ends with how to copy the values into Vercel's environment settings.
