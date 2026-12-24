# CI

The workflows in [`.github/workflows/`](../../.github/workflows) run the checks in CI; the folder stays where GitHub reads it.

`test-jobs.test.mjs` fails when a `bun run` step names a script that does not exist, when a job has no time limit, when the workflow of `commitlint` or `check` has a path filter, or when a root script with a parent (`test:x` under `test`) is not run by that parent.

A check that finds something only a person can decide writes one Markdown file into `$RUNNER_TEMP/needs-human/`, and the next step of its job runs `needs-human.mjs` on that directory: it labels the PR `needs-human` and comments the files' text, once per text. The `unit-test-exceptions` job of `ci.yml` does this when unit tests run less code ([`checks/tests/`](../tests/README.md)). A PR from a fork gets a read-only token, so the step skips it, and the note stays in the job's log.

## Where the jobs run

Every job runs on GitHub's machines, with `runs-on: ubuntu-26.04`. A public repo cannot use the organization's self-hosted runners by default, so it keeps no `CI_RUNNER` variable, and Renovate's `github-actions` manager keeps the image current.
