# yeah-no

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
