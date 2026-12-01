# Checks

Where and when each change is checked: before a commit or a push (git hooks) and in CI. Each folder here holds one of them and has its own `README.md`.

A check about one subject lives in the folder of that subject: the Renovate pin check is `maintenance/updates/check-renovate.mjs`, and CI only calls it. A new file that decides where or when checks run goes into the folder of its part here, or into a new folder beside them.
