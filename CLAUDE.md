# Bakery

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature-slug>/` (spec in `spec.md`, tickets in `issues/<NN>-<slug>.md`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root, created lazily. See `docs/agents/domain.md`.

## Workflow

- Test-driven development: for every ticket, write the failing tests first, then the code that makes them pass (see the `tdd` skill).
- Plan in the main session, on the model the user is writing in: read the ticket, decide the design, write the brief, check the result.
- All code is written by the `coder` subagent (`.claude/agents/coder.md`, Sonnet 5.5, high effort), to save tokens. `/implement` always sends the coding there, and so do fixes after a review. Start a new `coder` with a short brief instead of resuming one with a long context.
- Commit each finished ticket straight to `main`, so the next ticket's session starts from its code.

@AGENTS.md
