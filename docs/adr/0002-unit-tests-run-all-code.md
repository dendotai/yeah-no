---
status: accepted
---

# Unit tests run 100% of the code, and a list holds the exceptions

## Context and Problem Statement

Nobody reads every line and every test that an agent writes. The code needs a rule about tests that a program can check, with the same answer every time, and that covers old code and new files alike.

## Considered Options

- **100% of lines, functions and branches, with a list of exact exceptions**
- **A share of the changed lines, such as 80%**: it says nothing about the old code, and the 20% it lets go is where nobody looked.
- **A share of the whole code, such as 80%**: a new file with no test hides behind the others.
- **An outside service such as Codecov**: a token, a bot comment and a badge for a number that Vitest gives.
- **Vitest's own limits (`coverage.thresholds`)**: they leave out a file that Vitest cannot read, and stay green when a file gets better than its limit, so an old exception never shrinks.
- **`bun test --coverage`**: it counts lines and functions, and no branches.
- **Skip comments (`v8 ignore`)**: the exceptions would be spread over the code, where no one sees the list grow.

## Decision Outcome

Chosen option: "100% of lines, functions and branches, with a list of exact exceptions", because it is the one rule with nothing to judge: code has a test, or it stands on a list that a person agreed to.

- The rule covers `src/`, `scripts/`, `checks/` and `maintenance/`. Generated files are out, and so is `mirror/`, which is published once and never again.
- An exception has one of two reasons: the code just connects parts, or it needs a real outside service. It names the test that covers the code.
- A longer list waits for an explicit yes on the PR.
- How to work with it is in [checks/tests/README.md](../../checks/tests/README.md).

### Consequences

- Good, because a new file with no test fails the push that adds it.
- Good, because code that nothing can reach is found and deleted.
- Bad, because 100% shows that a test runs the code, and not that the test checks the right thing. A test states a behaviour someone relies on.
- Bad, because the coverage reporter is the project's own code, which a new major of Vitest can break. Its tests run real Vitest projects.
- Bad, because the terminal tests need `node-pty`, a native package, in place of Bun's own terminal: Vitest runs on Node. It is a dev dependency, so the published package still has no native module.
