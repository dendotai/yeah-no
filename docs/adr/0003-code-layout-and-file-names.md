---
status: accepted
---

# A module is a file or a directory with an `index.ts`, and files are named in kebab-case

## Context and Problem Statement

Nothing said how code is grouped into modules or how a file is named, so an agent can write a subject as several flat files that export to each other, and building and reviewing chats each judge the grouping and the names afresh, with judgements that drift.

TypeScript has no access level between a file and the whole project: an `export` makes a name visible to every file and every test. A module's inside is guarded only by where its files sit and which paths an import may name.

The tempting shape, one small file per function in a shared directory, keeps each file short, but a reader cannot tell which exports are the subject's interface and which are its parts.

## Considered Options

- **A file, or a directory whose `index.ts` is its interface, with kebab-case file names**
- **`@package` tags checked by Biome's `noPrivateImports`**: Biome follows a re-export to its source, so a function that `index.ts` re-exports cannot carry `@package`, and it stays importable past `index.ts`.
- **A directory for every module, one of a single file included**: its `index.ts` re-exports a file that has nothing to hide.
- **An export on `index.ts` for a test**: the published package's interface would grow for a file that never ships.
- **A lint pattern that fails every import into a directory**: it also fails imports into directories that only group files.

## Decision Outcome

Chosen option: "A file, or a directory whose `index.ts` is its interface, with kebab-case file names", because an import path then shows what is an interface, and every file here already has such a name.

The rules are in `CLAUDE.md`, "Code layout" and "File names". `src/index.ts` is the interface of the published package. The tests stand in `tests/`, beside `src/`, and import inner files such as `src/latin-letter.ts`, because they check each platform's table, which the package does not export.

### Consequences

- Good, because building and reviewing chats read one rule for where code goes, and a module's parts change without a change to the callers outside it.
- Good, because lint fails on a wrong name, an import cycle, and an import past the `index.ts` of a directory that `biome.json` names.
- Bad, because `biome.json` names each such directory by hand, so a new one that is not named there is not checked.
- Bad, because lint does not see the name of a directory. A review does.
