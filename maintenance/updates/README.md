# Updates

Every version pin in the project gets an update job or a reason why it has none. A version pin is any place that picks a version of something from outside the repo: an exact version, a range, a major only (`@v6`), `latest`, or copied content with no version string.

## How updates run

Renovate opens the update PRs. [`.github/workflows/renovate.yml`](../../.github/workflows/renovate.yml) runs it every Monday at 03:17 UTC, and **Run workflow** on the workflow's page in the Actions tab starts a run at any time. A tick of the checkbox "If you want to rebase/retry this PR, check this box" in an update PR's description starts a run too (the `pull_request_target` trigger on `edited`); every other edit of the description starts a run that the job's `if` skips, which shows as a `renovate` check with the result `skipping` on the PR. It runs as the project's own GitHub App: a PR opened with `GITHUB_TOKEN` starts no workflow, so its checks would never run. The workflow runs Renovate from `.github/package.json` ("CI tools" below), so Renovate bumps its own version like any other package. A failed run is read at Renovate's debug level with **Re-run jobs** → **Enable debug logging** on the run's page, because the log at the default level does not name a failed lock file update or post-upgrade command.

The workflow starts Renovate through `maintenance/updates/run-renovate.mjs`, because Renovate itself ends green when it could not update a PR. The script reads Renovate's report (`reportType: file`) and ends red when a branch in it has the result `error`, or when Renovate stopped before any PR, such as on an invalid `renovate.json` (`exitCodeForErrors`). Renovate's warnings do not turn a run red, because most good runs have some.

Each update PR runs every check in `.github/workflows/ci.yml` on the new version. Nothing merges unattended.

[`renovate.json`](../../renovate.json) holds the rules:

- Every dev dependency stays at an exact version (`:pinDevDependencies`), so what runs is what the PR tested.
- Every `uses:` keeps its full commit SHA, and Renovate updates the SHA and the `# vX.Y.Z` comment together.
- Every update, majors included, arrives in one PR a week (`group:all`), so a week's updates take one check run and one merge. Separate PRs all change `package.json` and `bun.lock`, so the merge of one puts the others in conflict, and each PR after the first runs its checks two times. A major that needs a code change holds back the other updates until its fix is in the PR ("An update PR with hand commits" below).
- Renovate proposes a version only once it is 5 days old (`minimumReleaseAge`), so malware scanners get time to flag a bad release and npm's 72-hour unpublish window has closed. A `[SECURITY]` update skips the wait, because Renovate's `vulnerabilityAlerts` defaults set `minimumReleaseAge` to null.
- Renovate keeps no Dependency Dashboard issue (`dependencyDashboard` off).
- An update PR's description holds the table of updates, Renovate's warnings and notes, the rebase/retry checkbox, and the release notes, in that order (`prBodyTemplate`). The checkbox comes before the release notes, because Renovate cuts a description at 50,000 characters, and a cut inside a code block of the release notes leaves the box unreachable. Renovate's configuration section and footer are left out, because they say the same in every PR.
- Intermediate packages: every update PR runs `maintenance/updates/update-intermediate-packages.mjs`, which deletes `bun.lock` and `.github/bun.lock` and resolves each again with `bun install --ignore-scripts`, so every intermediate package (one no `package.json` lists) moves to the newest version its parents' ranges allow, and each `package.json` stays as it is. Renovate moves only the packages a `package.json` lists, so without it a security fix for an intermediate package never arrives, and its Dependabot alert stays open. An intermediate package waits as long as `minimumReleaseAge` (bun's `--minimum-release-age`), except for a security fix: after the install the script runs `bun audit fix`, which reads the advisories from the npm registry with no token and moves each package with a hole to the lowest version without it that every parent's range allows, also a version that is younger than the wait. Everything else keeps its wait, and the log names each such fix. `bun audit fix` also moves an exact version in a `package.json`; the script puts that back, because a `[SECURITY]` update brings it. The run fails when the registry gives no list of advisories. A package that every `package.json` lists at an exact version skips bun's wait, because Renovate already applied it. A listed range keeps the wait, because bun picks its version. A package a listed parent needs in a younger version gets in too, because bun otherwise fails the install. Renovate's `lockFileMaintenance` does the same in a PR of its own, which `group:all` cannot hold. A fix that only an intermediate package needs arrives without the wait for Monday when an update PR is made again with **Run workflow**, or, with no update PR, from `bun maintenance/updates/update-intermediate-packages.mjs` in a PR of its own. Renovate runs only the commands that `RENOVATE_ALLOWED_COMMANDS` in `.github/workflows/renovate.yml` matches, so a new task command adds its pattern there.
- Every update PR that bumps `@biomejs/biome` runs `bun install`, then `bunx biome check --write --linter-enabled=false .` with the new Biome, and Renovate commits each file it changes. A Biome release can format or sort the same code another way, and no code passes `lint` under both versions, so the new form has to come in the PR that bumps Biome. A new lint rule still fails the PR, because its fix is a code decision; it gets a commit by hand ("An update PR with hand commits" below). A rule's `postUpgradeTasks` replace an earlier rule's for its packages, so this rule runs `update-intermediate-packages.mjs` first too.
- The CI tools (`renovate`, `semantic-release`) run only in workflows, so they sit in `.github/package.json` with their own `.github/bun.lock`, outside the root package: each job that runs one runs `bun install --frozen-lockfile --cwd .github` and the tool from `.github/node_modules/.bin`. The lockfile fixes every package the tools run and sends them to the dependency graph ("Security advisories" below), and Renovate's `bun` manager bumps them with no rule of its own. `commitlint` stays in the root `package.json`, because the `commit-msg` hook runs it, and so does `conventional-changelog-conventionalcommits`, the release config's preset, which semantic-release loads from the repo's `node_modules`. The `semantic-release-dry-run` job in `ci.yml` runs the new `semantic-release` with `--dry-run` on each PR, so a version that cannot load the release config fails its update PR, not the next release.
- Command-line tools in `tools.toml` (`maintenance/tools/README.md`): one regex rule reads `repo` and `version` from every table, with the `github-releases` datasource.

## A version another package does not allow

A package can name the versions of another package it works with (`peerDependencies`), and `bun install` puts a version outside that range beside it with exit code 0 and no warning. So after Renovate made its PRs, `maintenance/updates/run-renovate.mjs` compares each listed package in a PR's `bun.lock` with the ranges the other listed packages allow, and runs Renovate again for each pair that does not fit:

- The next run allows only the versions in that range (`allowedVersions` in `RENOVATE_PACKAGE_RULES`), so the PR takes the newest version that fits. When no version fits, the package that asks for the range stays on its version of the base branch.
- `RENOVATE_CHECKED_BRANCHES` makes Renovate build the PR again. Without it, an update that drops out of Renovate's list stays in the open PR.
- One comment on the PR names each held package, its version, the version it did not take, and the package that does not allow it. Every run tries the update again and changes that comment, or deletes it when nothing is held back.
- After three more runs the job ends red, and the comment names the pair that is left.
- A PR with commits by hand and a `[SECURITY]` PR get only the comment. A new build would throw away the commits, and a security fix that does not fit is a person's decision.
- A pair that does not fit on the base branch already stays as it is, and the comment names it.

No rule names a package or a version, so a pair that starts to fit needs no edit.

## The weekly PR across runs

The weekly PR keeps its branch (`renovate/all`), so each later run updates that branch and the same PR. A run with no update left closes the PR, adds `- autoclosed` to its title, and deletes the branch.

## An update PR in conflict

Tick the checkbox "If you want to rebase/retry this PR, check this box" in the PR's description. The tick starts the Renovate workflow, which makes the PR's commit again from the PR's base branch, and the PR's checks run on the new commit. Renovate empties the checkbox after its run.

## An update PR with hand commits

An update that needs a code change gets the fix as commits by hand in the PR's own branch, and the PR merges with them. Renovate stops updating a branch that has a commit by hand ([Renovate's docs](https://docs.renovatebot.com/updating-rebasing/)), so later runs leave the PR as it is until it merges.

- Never tick the checkbox on such a PR: the tick makes Renovate make its commit again and throws the hand commits away.
- A conflict there is cleared by merging the PR's base branch into the PR's branch by hand.
- A new Biome version can bring a lint rule that fails the PR. The fix goes into that same PR: change the code, or mute the line with a reason (`checks/lint/README.md`). A rule nobody wants is turned off once in `biome.json`, with the reason in `checks/lint/README.md`.
- A run that finds no update left for such a branch adds `- abandoned` to the PR's title and leaves the PR open; merge it or close it by hand.

## `bun.lock` is never edited by hand

Deleting a line of `bun.lock` makes Bun ignore the whole file and resolve every package again, so a change meant for one package moves all of them. Bun changes the file: `bun add --exact <name>@<version>`, `bun remove <name>`, or `bun install` after an edit of a `package.json`.

## One-time GitHub App setup

One app serves every repository of an owner (a user or an organization).

- Create the app: GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**. Name it `<owner> renovate`, turn off the webhook, and give it these repository permissions:
  - Read and write: Checks, Commit statuses, Contents, Issues, Pull requests, Workflows.
  - Read: Administration, Dependabot alerts, Metadata.
  - Each workflow job that makes a token of the app lists the permissions it needs as `permission-<name>` inputs, so a permission added here reaches a job only when its list has it too.
- Generate a private key on the app's page.
- Install the app on each repository that runs Renovate.
- Store the app's **Client ID** and the private key in the secret manager, then set them on the repository:

```bash
gh variable set RENOVATE_CLIENT_ID --body "$(op read "op://<vault>/<item>/renovate/client-id")"
op read "op://<vault>/<item>/renovate/private-key" | gh secret set RENOVATE_PRIVATE_KEY
```

The commands use the 1Password CLI as the example; any secret manager with a CLI works the same way.

## Assignee of the issues and PRs workflows open

The update PRs, the version pin PR, and the issues of `dependency-submission.yml` are assigned to the login in the organization variable `WORKFLOW_DEFAULT_ASSIGNEE`; with no value, each opens with no assignee.

## Declining an update

Renovate keeps no record of the updates it proposed: each run proposes the newest version of every package that is behind.

- **Decline an update with a rule in `renovate.json`** that skips its version (`"matchPackageNames": ["<name>"], "allowedVersions": "!/^1\\.2\\.3$/"`), then tick the checkbox in the weekly PR, so the PR is made again without it; a PR with hand commits reverts the package in its branch by hand instead. Delete the rule once a newer release passes.
- **Closing the weekly PR declines nothing:** the next run opens it again with the same title.

## Version pins with no update job

- `gh`: it comes with the runner image, which `runs-on: ubuntu-26.04` pins.
- The `$schema` URLs in `biome.json` and `renovate.json`: editor hints, always the newest on purpose.
- `docs/agents/` and the "Agent skills" section of `CLAUDE.md`: settings for skills installed outside the repo.
- `@den-ai/yeah-no` in `mirror/package.json`: a `*` range, which takes every version, in a package published once and never again.
- The Unicode CLDR tag in `scripts/generate-tables.ts` (`CLDR_TAG`): `release-43` is the last major release with the per-platform keyboard files the script reads. From `release-44` on, `keyboards/` holds only the 3.0 format, which has none of these layouts ([ADR 0001](../../docs/adr/0001-tables-from-cldr-one-per-platform.md)).
- The tags of xkeyboard-config and xorgproto in the same script (`XKB_TAG`, `XORGPROTO_TAG`): the tables the package ships are made from them, so a new tag comes with a new run of `bun run generate-tables` and a review of each letter that changed, as a `fix:` or `feat:` PR. CI compares the tables with the pinned tags, so a PR that moves only the tag fails. No job reports a new tag, because the letter keys of a default layout do not move (ADR 0001).

## A new version pin

A change that adds a kind Renovate does not find on its own adds a rule to `renovate.json` in the same commit, or adds its reason here. The rule for a line a `customManagers` rule reads is in the "Version pins" section of `CLAUDE.md`.

## Security advisories

A security advisory for a pinned version reaches the project as an update PR or an issue, never only as a notification or an email, because those have no owner and no reminder.

- **GitHub's Dependabot alerts:** GitHub's own parser reads `package.json` and workflows, not `bun.lock`, and raises no alert for an action pinned to a commit SHA. So on each push to `dev`, [`.github/workflows/dependency-submission.yml`](../../.github/workflows/dependency-submission.yml) sends every pin in Renovate's report, plus every package in each `bun.lock`, `.github/bun.lock` included, to the dependency graph as a snapshot (`maintenance/updates/build-dependency-snapshot.mjs`). Only installed versions go in: a range in a `package.json` (a peer, a package published to npm) goes in at the version that the nearest `bun.lock` installs for it, and a range that installs nothing is left out, because GitHub raises an alert for a range when any version in it has a hole. An action goes in at the version in its `# vX.Y.Z` comment. An npm package goes in as `runtime` when a path from the `dependencies`, `optionalDependencies` or `peerDependencies` of a `package.json` reaches it in `bun.lock` (an optional peer does not count), and as `development` otherwise, so an alert says whether the package's users get it. A new snapshot replaces the last one, so a removed or bumped pin closes its alert. A pin kind the script has no package URL for fails the job, so no pin drops out unseen.
- **The signal:** the weekly Renovate run reads the repo's alerts and opens a `[SECURITY]` update PR (`vulnerabilityAlerts`, on by default).
- **A dependency's own advisory list:** GitHub raises an alert only for an advisory it has reviewed, so the scheduled `dependency-submission` run reads the lists in "Advisory lists read weekly", up to 7 days after an advisory is published.

### One-time repository setup for advisories

- Turn on the dependency graph and Dependabot alerts, because the submission API refuses a snapshot while they are off: `gh api -X PUT repos/<owner>/<name>/vulnerability-alerts`.
- Create the labels the advisory issues take, when the repository lacks them: `gh label create p0 --description "Critical"`, `gh label create p1 --description "High"`, and `gh label create bug`.

## Version pins with no advisory source

These pins are left out of the snapshot, because GitHub keeps no advisories for them:

- **Runner images (`ubuntu-26.04`) and the tools on them:** no advisory database lists a runner image.
- **Node (`.node-version`, `node-version` in the workflows):** Node publishes its security releases on nodejs.org, in no GitHub ecosystem.
- **A pin with no version of its own:** `node-version-file` goes in where its version is.

## Advisory lists read weekly

Each Monday, and on a run started with **Run workflow**, `dependency-submission` reads each list in `maintenance/updates/advisory-lists.json` (`maintenance/updates/check-advisory-lists.mjs`), takes each pinned version from Renovate's report, and opens one `bug` issue per advisory whose version range covers the pinned version, `p0` when critical and `p1` otherwise. It opens no second issue for an advisory that has one in any state, so a closed issue is the decision on that advisory. An entry names the dependency as Renovate's report does (`depName`) and the repository that publishes its advisories (`repo`, the same as `depName` when left out).

- **Bun (`packageManager` in `package.json`):** read from `repos/oven-sh/bun/security-advisories`. Bun publishes its advisories in its own repository, and GitHub's reviewed database holds none of them.

## The check on each push

Renovate skips a line its regex rule cannot match, and a file its ignore presets cover (`config:recommended` ignores `**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/__fixtures__/**`, `**/examples/**`, `**/vendor/**` and `**/node_modules/**`; `ignorePaths` in `renovate.json` keeps only `**/node_modules/**`), and reports no error. So on each push to `dev`, [`.github/workflows/dependency-submission.yml`](../../.github/workflows/dependency-submission.yml) runs Renovate in extract-only mode on the checkout, and `maintenance/updates/check-renovate.mjs` compares its report with the repo:

- Every regex finding against the places in `maintenance/updates/renovate-pins.json`, both ways and counted, so a file with two versions of one name has two lines in the list, and the loss of one of them shows.
- Every tracked `package.json` with a dependency whose range is not `*`, and every workflow with a `uses:` line or a versioned `runs-on:`, against the files the `bun` and `github-actions` managers found.

A pin Renovate found that the list lacks opens one PR that adds a line for each such pin (`maintenance/updates/open-pins-pr.mjs`, as the Renovate app), so the PR needs no edit before it merges; a pin an open PR already adds joins that PR. When a rule in `renovate.json` matches a line it should not, fix the rule, then close the PR.

A listed pin Renovate no longer finds, or a file a manager skipped, opens one issue, **Renovate missed an expected version pin**, labelled `needs-human`, or comments on it when it is already open, because the fix needs to know whether the change was meant. Fix the rule or the list, then close the issue.

A script that reads another tool's output (a report, a `--json` answer) fails with its own message on any other shape, and its tests include an empty and a partial answer, because the other tool can change its shape in any release.
