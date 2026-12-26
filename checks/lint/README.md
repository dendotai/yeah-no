# Lint

The `lint` script in [`package.json`](../../package.json) runs Biome on the repo, then `wrapped-comments.mjs`.

A warning fails lint too (`--error-on-warnings`), because a warning that passes is read by no one. Fix the code, or mute the line with `// biome-ignore lint/<group>/<rule>: <reason>`. An info does not fail it: Biome has no flag for that.

## Imports

- `noImportCycles` fails when files import each other in a loop. A type-only import does not count. The order in which a loop is fixed is in [`CLAUDE.md`](../../CLAUDE.md), "Code layout".
- `noRestrictedImports` fails an import past a directory's `index.ts`, once `biome.json` names the directory. A directory that gets an `index.ts` as its entry gets its pattern in the same change. `./reports` then passes, `./reports/totals` fails, and `./totals` inside the directory passes:

```json
"noRestrictedImports": {
  "level": "error",
  "options": {
    "patterns": [
      {
        "group": ["**/reports/**"],
        "message": "Import a directory module through its index.ts, not a file inside it."
      }
    ]
  }
}
```

`src/` has no pattern, because only `tests/` imports it, and the tests of its inside import its files.

## File names

`useFilenamingConvention` asks for kebab-case, as the "File names" section of [`CLAUDE.md`](../../CLAUDE.md) says. The rule reads the names of TypeScript and JavaScript files, not of JSON or Markdown files, and never the name of a directory. A file whose name another program fixes is left out by its path in an `overrides` entry of `biome.json`.

`file-names.test.mjs` lints empty files with good and bad names under the repo's config, and fails when the config stops flagging a bad one.

## Wrapped comments

`wrapped-comments.mjs` checks the "Line breaks" rule of [`CLAUDE.md`](../../CLAUDE.md) in the comments of each TypeScript, JavaScript and CSS file git tracks or would track. `bun run lint` fails on a comment point wrapped over several lines and names the file and the line; `bun run format` joins it. Biome cannot do it: it leaves the text of a comment alone. Nothing checks Markdown.

- A comment line continues the point above it, unless that line ends a sentence (`.`, `!`, `?`, `:`, `;`, a bracket), a heading between dashes (`// --- setup ---`) or a link, because this repo writes the points of one comment on consecutive lines. So a heading with no full stop is joined to the text under it: end it with a full stop, or put an empty comment line after it.
- An empty comment line, a list item (`-`, `* `, `1.`) and a JSDoc tag (`@`) start a new point.
- A directive (`biome-ignore`, `@ts-expect-error`), a line indented past the comment's text, a fenced block, the code of an `@example`, commented-out code and a divider line (`// ----`) stay as written.
- A generated file (`*.generated.*`) keeps the comments its script writes.
- The check misses a wrapped line that looks like code: one that starts with a bracket or with a word such as `import`.
- A file with a syntax error is skipped, and Biome reports the error.

`wrapped-comments.test.mjs` holds each of these cases and runs the script in a scratch git repo.
