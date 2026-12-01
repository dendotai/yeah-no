# yeah-no

## Conventions

Follow the conventions of the tools and libraries we use (Bun, TypeScript, Biome, …) as closely as possible — the idiomatic, documented pattern is the default. Treat **unintentional** divergence (drift, copy-paste, history artifacts) as debt to revert toward the convention, not status quo to preserve. Diverge only **deliberately**, to do something a convention genuinely can't — and when you do, document _why_ right at the divergence. When unsure what's idiomatic, check the official docs instead of inventing.

Architecture decisions with non-obvious rationale live in `docs/adr/` — decisions that look wrong/accidental but are deliberate, whose _why_ isn't visible in the code. When you notice such a decision being made or discussed — a deliberate choice likely to be re-questioned later whose rationale isn't in the code — **proactively prompt the user to record it as an ADR**; don't let it pass silently.

A gap a change would leave goes to the user as a question: fix it now, open an issue, or accept it. Only an accepted one goes into `docs/limitations.md`, with the reason why it is accepted, because a gap written down with no issue is fixed by no one.

## Comments

A comment earns its place by adding something the code can't say itself — a _why_, a non-obvious constraint, a deliberate divergence. Before writing one, check whether it just restates the code or names what a type/identifier already makes clear; if so, the code reads better without it.

A _why_ still has to clear that bar: if the reason is already evident from the code, stating it adds nothing. The test is whether a careful reader would actually be unsure without the comment.

## Line breaks

In a file in this repo, write each paragraph, list item, and comment point on one line, whoever writes it, Claude included; the editor soft-wraps, and no tool in this repo rewraps text. Line breaks go between paragraphs, list items, table rows, code blocks, separate comment points, and directive lines (`biome-ignore`, `@ts-expect-error`, JSDoc `@` tags).

## Tests

Fixture people are `Ada` / `ada@example.com` — reuse that identity wherever a test needs a named user.

## Commands

Document every `package.json` script in the nearest README: one concise line on what it does plus an example invocation (show both the with-args and no-args forms when both exist). Keep it short. Don't comment `package.json` itself — it's strict JSON.

## Version pins

A change that adds a version pin, or moves, renames or reshapes a line a `customManagers` rule in `renovate.json` reads, updates `renovate.json` and `maintenance/updates/renovate-pins.json` in the same commit, because Renovate skips a version pin it cannot find and reports no error. `maintenance/updates/check-renovate.test.mjs` fails when the two disagree, and on a push to `dev` the `dependency-submission` workflow opens a PR for a pin the list lacks, and a `needs-human` issue for a listed pin Renovate missed. What counts as a version pin, and the ones with no update job, are in `maintenance/updates/README.md`.

## Branches

Feature branches merge into `dev` via PR. `main` follows `dev`; keep them close.

## Releases

The full process lives in `RELEASING.md`. Agent essentials: commit prefixes decide the published version (`fix:` → patch, `feat:` → minor, `BREAKING CHANGE:` footer or `!` → major; other prefixes release nothing). A release PR (`dev` → `main`) is titled `Release TBD` with a `## What's Changed` commit list; the publish run retitles it to the released version. Merge release PRs with a merge commit, never squash. `package.json` stays at `0.0.0` — never bump it by hand and never push a `v*` tag by hand. `mirror/` is the unscoped `yeah-no` package, published once and never again.

## Tables

`src/tables.generated.ts` and `tests/fixtures/layouts.generated.json` come from `bun run generate-tables`; never edit them by hand. CI fails when they differ from what the script makes from CLDR. A layout is added in the script's `LANGUAGES` list, then the script runs again.

## Git hooks

`checks/githooks/README.md` holds the hook rules. Never pass `--no-verify`: fix what the hook reports.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary, plus `tracking`, `in-progress`, and priority labels `p0`–`p3`. See `docs/agents/triage-labels.md`.

### Domain docs

Single context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
