# yeah-no

## Conventions

Follow the conventions of the tools and libraries we use (Bun, TypeScript, Biome, …) as closely as possible — the idiomatic, documented pattern is the default. Treat **unintentional** divergence (drift, copy-paste, history artifacts) as debt to revert toward the convention, not status quo to preserve. Diverge only **deliberately**, to do something a convention genuinely can't — and when you do, document _why_ right at the divergence. When unsure what's idiomatic, check the official docs instead of inventing.

Architecture decisions with non-obvious rationale live in `docs/adr/` — decisions that look wrong/accidental but are deliberate, whose _why_ isn't visible in the code. When you notice such a decision being made or discussed — a deliberate choice likely to be re-questioned later whose rationale isn't in the code — **proactively prompt the user to record it as an ADR**; don't let it pass silently.

A gap a change would leave goes to the user as a question: fix it now, open an issue, or accept it. For a gap only a rare case reaches (no ordinary use of the package leads to it), the question recommends accept, because a fix adds code to maintain for a case almost no one reaches. Only an accepted one goes into `docs/limitations.md`, with the reason why it is accepted, because a gap written down with no issue is fixed by no one.

## Code layout

These rules decide how code is grouped into modules and what guards a module's inside; implement, review and an architecture review judge code by them, so their judgements match. See [ADR 0003](docs/adr/0003-code-layout-and-file-names.md).

- A module that fits in one file stays a file; what it does not export is its inside.
- A module that spans several files is a directory whose `index.ts` is its interface. Outside the directory, a file imports only the directory, never a file inside it.
- `src/` is such a module, and its `index.ts` is what the published package exports. `tests/` holds the tests of its inside too, so a test there may import a file of `src/`.
- A directory with no `index.ts` only groups files, and its files are imported one by one: `scripts/`, and the directories in `checks/` and `maintenance/`.
- An import cycle is fixed at its misplaced edge, in this order: a function that sits in the wrong module moves to the module whose job it does; otherwise the caller that imports both passes it into the lower-level module; otherwise the module splits along its two concerns.
- A test that a test at the interface already covers is deleted.
- An export added to an `index.ts` only so a test can reach it is a fault: the test imports the inner file.

Lint fails on an import cycle, and on an import past the `index.ts` of a directory that `biome.json` names. A new directory with an `index.ts` gets its name there in the same change (`checks/lint/README.md`, "Imports").

## File names

Every TypeScript and JavaScript file is kebab-case, `latin-letter.ts`, and lint fails on another form (`checks/lint/README.md`, "File names"). Its test has the same name, `latin-letter.test.ts`, and a file a script writes ends in `.generated.ts`. Lint does not see the name of a directory. A rename that changes only capitals is a `git mv`, because a Mac does not see it as a change.

## Comments

A comment earns its place by adding something the code can't say itself — a _why_, a non-obvious constraint, a deliberate divergence. Before writing one, check whether it just restates the code or names what a type/identifier already makes clear; if so, the code reads better without it.

A _why_ still has to clear that bar: if the reason is already evident from the code, stating it adds nothing. The test is whether a careful reader would actually be unsure without the comment.

## Line breaks

In a file in this repo, write each paragraph, list item, and comment point on one line, whoever writes it, Claude included; the editor soft-wraps, and no tool in this repo wraps text. Line breaks go between paragraphs, list items, table rows, code blocks, separate comment points, and directive lines (`biome-ignore`, `@ts-expect-error`, JSDoc `@` tags). For comments in TypeScript and JavaScript, lint fails on a wrapped point and `bun run format` joins it (`checks/lint/README.md`, "Wrapped comments").

## Tests

Unit tests run 100% of the code: every line, function and branch. `bun run test` fails on a line no test runs, and `checks/tests/README.md` says what to do then. A test states a behaviour someone relies on, because a test that only runs the code hides that nothing checks it.

Fixture people are `Ada` / `ada@example.com` — reuse that identity wherever a test needs a named user.

A test run uses parallelism: first where it costs nothing (a flag, a config option), then through changes in order of increasing cost. A costlier change wins over a free one when it helps more in the long run, for example tests that own their state, so any runner can split them.

## Commands

Document every `package.json` script in the nearest README: one concise line on what it does plus an example invocation (show both the with-args and no-args forms when both exist). Keep it short. Don't comment `package.json` itself — it's strict JSON.

A program a `package.json` script runs is a devDependency of the project, never a global install, because a global one runs whatever version the machine has.

A script stays only where no agent is there to run its step: a CI job, a scheduled workflow (Renovate's `postUpgradeTasks` included), a git hook, a Claude Code hook, or a `package.json` lifecycle script (`prepare`) starts it. A step an agent runs in a chat, a `package.json` script it types included, is a line in the nearest README, run with commands that already exist, because a script costs upkeep, breaks on a case it never foresaw, and leads a later chat to follow the script and forget the step's goal. A script only an agent runs stays when the owner said yes to a failure the README line cannot prevent, and its README line says `Script, because <failure>`; a new one is that question to the owner before its first line.

## Version pins

A change that adds a version pin, or moves, renames or reshapes a line a `customManagers` rule in `renovate.json` reads, updates `renovate.json` and `maintenance/updates/renovate-pins.json` in the same commit, because Renovate skips a version pin it cannot find and reports no error. `maintenance/updates/check-renovate.test.mjs` fails when the two disagree, and on a push to `dev` the `dependency-submission` workflow opens a PR for a pin the list lacks, and a `needs-human` issue for a listed pin Renovate missed. What counts as a version pin, and the ones with no update job, are in `maintenance/updates/README.md`.

## Branches

Feature branches merge into `dev` via PR. `main` follows `dev`; keep them close.

## Releases

The full process lives in `RELEASING.md`. Agent essentials: commit prefixes decide the published version (`fix:` and `perf:` → patch, `feat:` → minor, `BREAKING CHANGE:` footer or `!` → major; other prefixes, `docs:` included, release nothing). A release PR (`dev` → `main`) is titled `Release TBD` with a `## What's Changed` commit list; the publish run retitles it to the released version. Merge release PRs with a merge commit, never squash. `package.json` stays at `0.0.0` — never bump it by hand and never push a `v*` tag by hand. `mirror/` is the unscoped `yeah-no` package, published once and never again.

## Tables

`src/tables.generated.ts` and `tests/fixtures/layouts.generated.json` come from `bun run generate-tables`; never edit them by hand. CI fails when they differ from what the script makes from CLDR. A layout is added in the script's `LANGUAGES` list, then the script runs again.

## Git hooks

In a fresh clone, run `bun install` before the first commit, because the `prepare` script turns the hooks on at install, and a commit before it is checked only in CI.

`checks/githooks/README.md` holds the hook rules and the Claude Code hook that checks a PR title, and the table "Where each check runs" in `checks/README.md` says which check runs at which moment. Never pass `--no-verify`: fix what the hook reports.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary, plus `tracking`, `in-progress`, `stack`, `blocks-release`, and priority labels `p0`–`p3`. See `docs/agents/triage-labels.md`.

### Domain docs

Single context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
