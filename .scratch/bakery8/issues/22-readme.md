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
