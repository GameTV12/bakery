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
- Implement each ticket in its own subagent on Sonnet with high effort, to save tokens.
- Commit each finished ticket straight to `main`, so the next ticket's session starts from its code.

@AGENTS.md
