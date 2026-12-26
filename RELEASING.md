# Releasing

@den-ai/yeah-no is published to npm by CI. No release step runs on a laptop, and no version number is ever written by hand.

## How a release happens

1. Feature PRs merge into `dev`. Releasable work accumulates there — nothing is published until a promotion.
2. Release only when `dev` holds a change users get, and no open issue has the label `blocks-release` ([docs/agents/triage-labels.md](docs/agents/triage-labels.md#the-label-blocks-release)): the `release-blockers` check of the release PR is red while one is open.
3. Open a **draft** PR from `dev` into `main`:
   - title: `Release TBD` — the version does not exist yet, it is computed during the publish run;
   - body: `## What's Changed` with the commits since the last release tag (short hash + subject + PR reference; merge commits excluded).
4. Read the docs against it: `README.md`, `description` in `package.json`, and every file in `docs/` except `docs/adr/`. Check them against the commits in `## What's Changed` and against the version the PR's `semantic-release-dry-run` job logs (`The next release version is 1.2.0`). Push each fix to `dev`, where it joins the PR, then mark it ready. The README on npm changes only with a publish, and npm shows a Mermaid block as its source text, so the README holds none.
5. Merge that PR **with a merge commit — never squash**. The commit prefixes are the version input; a squash would replace them with the PR title and release nothing.
6. The push to `main` runs `.github/workflows/publish.yml`:
   - the gate `checks` (`scripts/wait-for-release-checks.sh`) runs no check again: it reads every check run on the release PR's head commit, waits up to 25 minutes for one that still runs, and stops the release on any that did not pass. A cancelled check of `maintenance.yml` or `renovate.yml` does not count, because a newer run stopped it, and of several `release-blockers` checks the newest one counts;
   - semantic-release computes the version from the commits since the last tag, by the table below;
   - npm publish via trusted publishing (OIDC — no tokens exist anywhere), with provenance; `prepack` builds `dist/` so the package runs under plain Node;
   - the `vX.Y.Z` tag is pushed and the GitHub release notes are written;
   - the merged PR is retitled to `Release vX.Y.Z`.

## Invariants

- `package.json` stays at `0.0.0` on purpose. The real version lives in git tags and on npm. Never bump it by hand.
- Never push a `v*` tag by hand.
- commitlint checks every commit and the title of every PR into `dev`, so the version math never meets a malformed commit message. A squash merge of a PR with two or more commits writes the PR title as the commit subject.
- semantic-release runs at the exact version that `.github/package.json` pins, with its own `.github/bun.lock`, in `publish.yml` and in the `semantic-release-dry-run` job of `ci.yml`, on the Node that `.node-version` names. `engines.node` is the promise to users, and the `check` job's plain-Node run proves it. That job dry-runs it on every PR, so a version that cannot load the release config fails its own PR.
- Renovate's weekly PR bumps `semantic-release` in `.github/package.json` and `conventional-changelog-conventionalcommits`, the release config's preset, in the root `package.json` together, because the preset must match the changelog writer semantic-release ships.
- A promotion with nothing releasable (only `docs:`, `chore:`, `ci:`, `test:` or `refactor:` commits) is harmless: the workflow exits without publishing, and the PR keeps its `Release TBD` title.

## Which prefix raises which part

| Commits since the last tag                              | Release             |
| ------------------------------------------------------- | ------------------- |
| a `fix:` or a `perf:`                                   | `v1.1.2` → `v1.1.3` |
| a `feat:`                                               | `v1.1.3` → `v1.2.0` |
| a `!` after any type, or `BREAKING CHANGE:` in the body | `v1.2.0` → `v2.0.0` |
| only `docs:`, `chore:`, `test:`, `refactor:`, `ci:`, …  | no release          |

The rules are the `conventionalcommits` preset, which reads the `!`, with semantic-release's default rules. A `docs:` commit releases nothing, because each docs fix would otherwise make a version that changes nothing for the package's users; a README change reaches npm with the next `feat:`, `fix:` or `perf:` release. `release.presetConfig.types` lists the types the release notes show, `docs` among them, so that release's notes list the docs commits since the last tag. `preset` and `presetConfig` sit at the root of `release` in `package.json`, because the dry run's `--plugins` drops each plugin's own options.

## The unscoped `yeah-no` name

`yeah-no@0.0.0` was published once by hand from `mirror/` and is never published again. It re-exports `@den-ai/yeah-no` and depends on it with `*`, so a new install gets the newest release. The README names only `@den-ai/yeah-no`.

The first publish of `@den-ai/yeah-no` was a placeholder `0.0.0` by hand, because npm sets a trusted publisher only for a package that already exists.
