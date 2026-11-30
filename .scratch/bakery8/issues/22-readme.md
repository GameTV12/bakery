# 22: README in English and Czech

**What to build:** README.md in English and README.cs.md in Czech, so a reviewer can try everything and follow the reasoning. They cover what the app does, why it looks the way it does, how it was built and what comes next.

**Blocked by:** 21 UI and catalog in five languages

**Status:** ready-for-agent

- [ ] First line of each README links to the other.
- [ ] Getting started: links to the live site and the bot, the demo Staff credentials, how to reserve as a Guest, and the Stripe test cards.
- [ ] "Why": the owner's problem, the Bake Runs model, the trust rule, how the AI assistant works, and the zero-cost choices.
- [ ] "How this was built", with links to each artifact:
  - the grilling session;
  - GLOSSARY.md;
  - the ADRs;
  - the research notes;
  - the spec and tickets.
- [ ] A Mermaid diagram:
  - the web, Telegram and Staff channels feed one assistant engine;
  - that engine feeds the Reservation and Bake Plan core;
  - WhatsApp is shown dashed as a next step.
- [ ] "Next steps":
  - WhatsApp: a good idea in theory but not for a take-home, because it needs a Meta business account, its own number and per-message pricing;
  - Bolt/foodora through Deliverect;
  - a Fio bank feed;
  - stock and POS integration;
  - ML forecasting;
  - SMS and other notifications.

## Comments

- From ticket 01: link the setup wizard, `scripts/setup.sh`, from a short developer-setup section; the wizard skill asks for a README link so the next person runs the script instead of asking an AI. It needs bash: on Windows use Git Bash, since `bash` in PowerShell starts WSL (`& "C:\Program Files\Git\bin\bash.exe" scripts/setup.sh`).
- From ticket 02: CI (`.github/workflows/ci.yml`) runs on every push, and main is pushed only at the end, here, so CI may not have run yet. Once the user agrees, push main, check the run (`gh run list --limit 1`), fix what fails, then tick the test-database box in ticket 02.
- From ticket 03: `README.md` already exists with the demo Staff credentials, and `src/db/seed.test.ts` checks that they stay in it. Extend the README, do not drop them.

- From ticket 14: `README.md` has a "Telegram bot" section with how to connect it; add the link to the bot (`https://t.me/<TELEGRAM_BOT_USERNAME>`) once it exists.
