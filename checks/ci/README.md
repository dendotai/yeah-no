# CI

The workflows in [`.github/workflows/`](../../.github/workflows) run the checks in CI; the folder stays where GitHub reads it.

`test-jobs.test.mjs` fails when a `bun run` step names a script that does not exist, when a job has no time limit, when the workflow of `commitlint` or `check` has a path filter, or when a root script with a parent (`test:x` under `test`) is not run by that parent.

## Where the jobs run

Every job runs on GitHub's machines, with `runs-on: ubuntu-26.04`. A public repo cannot use the organization's self-hosted runners by default, so it keeps no `CI_RUNNER` variable, and Renovate's `github-actions` manager keeps the image current.
