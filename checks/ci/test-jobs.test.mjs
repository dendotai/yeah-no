import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";

const ROOT = join(import.meta.dirname, "../..");
const ROOT_PACKAGE = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

const WORKFLOWS = join(ROOT, ".github/workflows");
const workflow = (file) => parse(readFileSync(join(WORKFLOWS, file), "utf8"));
const words = (command) => command.split(/\s+/).map((word) => word.replace(/['"]/g, ""));
// One line per command; a `run: |` step holds one command per line.
const commands = (job) =>
  (job?.steps ?? []).flatMap((step) =>
    (step.run ?? "")
      .split("\n")
      .map((line) => words(line.trim()).join(" "))
      .filter(Boolean),
  );

test("each `bun run` step names a script of the root package", () => {
  const wrong = readdirSync(WORKFLOWS).flatMap((file) =>
    Object.entries(workflow(file).jobs).flatMap(([name, job]) =>
      commands(job)
        .filter((line) => {
          const script = line.match(/^bun run ([^\s-]\S*)/)?.[1];
          return script && !ROOT_PACKAGE.scripts[script];
        })
        .map((line) => `${file} ${name}: ${line}`),
    ),
  );
  expect(wrong).toEqual([]);
});

// A job with no limit runs for GitHub's six hours when a step hangs.
describe("time limits", () => {
  for (const file of readdirSync(WORKFLOWS)) {
    for (const [name, job] of Object.entries(workflow(file).jobs)) {
      // A job that calls another workflow takes the limits of that workflow's jobs.
      if (job.uses) continue;
      test(`\`${name}\` in ${file} has \`timeout-minutes\``, () => {
        expect(job["timeout-minutes"]).toBeTypeOf("number");
      });
    }
  }
});

// A path filter belongs to a whole workflow. `commitlint` reads a PR's commits, not its files, and `check` runs lint, which checks the format of Markdown too, so the workflow of each has no filter and a PR that changes only docs still gets both checks. `release-blockers` holds back a release of docs alone too.
for (const job of ["commitlint", "check", "release-blockers"]) {
  test(`the workflow of \`${job}\` has no path filter`, () => {
    const triggers = readdirSync(WORKFLOWS)
      .map(workflow)
      .filter(({ jobs }) => jobs[job] && !jobs[job].uses)
      .flatMap(({ on }) => Object.values(on));
    expect(triggers).not.toHaveLength(0);
    const filters = triggers.flatMap((trigger) =>
      Object.keys(trigger ?? {}).filter((key) => key.startsWith("paths")),
    );
    expect(filters).toEqual([]);
  });
}

describe("script trees", () => {
  const scripts = ROOT_PACKAGE.scripts;
  const parentOf = (script) => {
    const parent = script.slice(0, Math.max(script.lastIndexOf(":"), 0));
    return !parent || scripts[parent] ? parent : parentOf(parent);
  };

  // A glob (`'test:*'`) matches across colons, so it also runs each parent below it, and their leaves run more than once. A parent names each child.
  test("no script runs a script glob", () => {
    const globs = Object.entries(scripts).filter(([, command]) =>
      words(command).some((word) => word.endsWith(":*")),
    );
    expect(globs).toEqual([]);
  });

  for (const child of Object.keys(scripts).filter((script) => parentOf(script))) {
    const parent = parentOf(child);

    test(`\`${parent}\` reaches \`${child}\``, () => {
      expect(words(scripts[parent])).toContain(child);
    });
  }
});
