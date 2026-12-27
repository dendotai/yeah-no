# Checks

Where and when each change is checked: before a commit or a push (git hooks), before a PR (a Claude Code hook) and in CI. Each folder here holds one of them and has its own `README.md`.

A new file that decides where or when checks run goes into the folder of its part here, or into a new folder beside them.

## A false alarm

A false alarm is excused on its line, with Biome's own comment that names the rule, and the reason beside it: `// biome-ignore lint/<group>/<rule>: <reason>` on the line above. A rule turns off for the whole repo only when it is false for every line, with the reason in the tool's config, because a rule that is off misses the real fault on every other line.

A finding in a workflow file is excused with `# zizmor: ignore[<audit>] <reason>` at the end of its line ([lint/README.md](lint/README.md#workflow-files)).

A warning in a unit test is excused in `expectedWarnings` of `vitest.config.ts` ([tests/README.md](tests/README.md), "A warning in a test").

## Where each check runs

This table is the one map of every check and the moment it runs. A PR that adds a check or moves one changes its row here.

During the work, Claude runs the new tests and the tests the change can reach; no tool enforces it. After that, each check runs at the earliest moment its time allows: a git hook takes a check that runs in seconds, and CI takes the others. A push skips the checks that exactly this code already passed ([githooks/README.md](githooks/README.md)).

| Check                                                                      | Git hook     | Claude, before `gh pr create` | PR into `dev`                                  | After the merge to `dev` | PR into `main` | Set in                                                                                                              |
| -------------------------------------------------------------------------- | ------------ | ----------------------------- | ---------------------------------------------- | ------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------- |
| `commitlint`                                                               | `commit-msg` | yes, the PR title             | yes                                            | —                        | —              | `.githooks/commit-msg`, `.claude/hooks/block-pr-until-title-passes-commitlint.mjs`, `.github/workflows/commits.yml` |
| `lint`, zizmor on the workflow files included                              | `pre-commit` | —                             | yes                                            | yes                      | yes            | `.githooks/pre-commit`, `.github/workflows/ci.yml` (`check`)                                                        |
| `typecheck`, unit tests of 100% of the code with no unexpected warning     | `pre-push`   | —                             | yes                                            | yes                      | yes            | `.githooks/pre-push`, `ci.yml` (`check`)                                                                            |
| The tables match CLDR, the packed package installs                         | —            | —                             | yes                                            | yes                      | yes            | `ci.yml` (`check`)                                                                                                  |
| The list of unit test exceptions                                           | —            | —                             | yes: a longer list labels the PR `needs-human` | —                        | yes            | `ci.yml` (`unit-test-exceptions`), [tests/README.md](tests/README.md)                                               |
| The semantic-release dry run                                               | —            | —                             | yes                                            | —                        | yes            | `ci.yml` (`semantic-release-dry-run`)                                                                               |
| Version pins Renovate finds                                                | —            | —                             | —                                              | yes                      | —              | `.github/workflows/dependency-submission.yml`                                                                       |
| The release blockers: an open issue labelled `blocks-release` fails the PR | —            | —                             | —                                              | —                        | yes            | `.github/workflows/release-blockers.yml`                                                                            |

A push to `main` runs none of them again: `publish.yml` reads the results on the release PR's head and publishes only when all passed (`RELEASING.md`).
