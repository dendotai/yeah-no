# CI

The workflows in [`.github/workflows/`](../../.github/workflows) run the checks in CI; the folder stays where GitHub reads it.

`test-jobs.test.mjs` fails when a `bun run` step names a script that does not exist, when a job has no time limit, when the workflow of `commitlint`, `check` or `release-blockers` has a path filter, or when a root script with a parent (`test:x` under `test`) is not run by that parent.

`workflow-shell.test.mjs` fails when a workflow lacks `defaults: run: shell: bash`, or a job sets a `defaults.run` of its own without it. GitHub's default shell has no `pipefail`, so a command that fails in front of a pipe would leave its step green. With `pipefail`, `printf … | grep -q` can fail on a long text although it matches, because `grep` stops reading at the first match: write `grep -q … <<<"$text"`.

`docs-only-paths.test.mjs` holds the one list of paths that a workflow skips when a change touches docs alone, and fails when a workflow's own copy differs. A workflow that does read one of those files goes into the test's `READ_ANYWAY`, with the reason.

A check that finds something only a person can decide writes one Markdown file into `$RUNNER_TEMP/needs-human/`, and the next step of its job runs `needs-human.mjs` on that directory: it labels the PR `needs-human` and comments the files' text, once per text. The `unit-test-exceptions` job of `ci.yml` does this when unit tests run less code ([`checks/tests/`](../tests/README.md)). A PR from a fork gets a read-only token, so the step skips it, and the note stays in the job's log. A PR into `main` is skipped too, because each of its changes had its decision in the PR into `dev`.

## A red workflow on `dev`

A workflow that runs on `dev` with no PR behind it, on a push (`CI`, `dependency-submission`) or on a schedule (`dependency-submission`, `maintenance`, `renovate`), shows a red run only in GitHub's emails. The daily job `report-red-workflows` in `maintenance.yml` runs `report-red-workflows.mjs`, which reads the workflow files of the repo, so a new workflow is covered with no change. For each one with a job that has been red for over a day, it opens the issue **Fix: `<workflow>` on dev is red**, labelled `bug`, with each red job and its first red run. It closes the issue when none of these jobs is red any more.

- Each job is judged alone, because a green run may have skipped the red job: a push to `dev` runs only the `check` job of `CI`.
- A cancelled or skipped run or job counts as neither red nor green. A run that GitHub could not start counts as red.
- A run started by hand can close the issue and never opens one, because the person who started it sees its result. A red run that passes when it is run again counts as green.
- Runs on `main` are not covered: whoever merges a release waits for its publish run.

## Where the jobs run

Every job runs on GitHub's machines, with `runs-on: ubuntu-26.04`. A public repo cannot use the organization's self-hosted runners by default, so it keeps no `CI_RUNNER` variable, and Renovate's `github-actions` manager keeps the image current.
