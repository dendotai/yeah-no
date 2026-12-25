import { defineConfig } from "vitest/config";
import { unitTests } from "./checks/tests/unit-tests.ts";

// The top-level directories with JavaScript or TypeScript. `mirror/` is left out: it is published once and never again, and its one line exports a package this repo does not install.
const DIRECTORIES = ["checks", "maintenance", "scripts", "src"];

export default defineConfig({
  test: {
    ...unitTests({
      source: [
        ".claude/hooks/*.mjs",
        ...DIRECTORIES.map((directory) => `${directory}/**/*.{mjs,ts}`),
      ],
      leftOut: ["**/*.generated.*"],
    }),
    include: [...DIRECTORIES, "tests"].map((directory) => `${directory}/**/*.test.{mjs,ts}`),
  },
});
