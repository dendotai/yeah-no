# Lint

The `lint` script in [`package.json`](../../package.json) runs Biome on the repo.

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
