# yeah-no

A `y/n` prompt for Node and Bun CLIs that answers on any keyboard layout, and the letter lookup it is built on.

On a Russian layout the `Y` key types `н`, and a terminal sends only that letter, never the key. A prompt that waits for `y` ignores the user who pressed `Y`. yeah-no maps `н` back to `y` from tables of real layout data, with no native module and no install script.

The lookup covers all 26 letter keys, not only `Y` and `N`, so letter shortcuts work on these layouts too: `й` is `q` and `в` is `d` on Russian. The `y/n` prompt is its first use.

```bash
bun add @den-ai/yeah-no
```

```ts
import { confirm } from "@den-ai/yeah-no";

if (await confirm("Apply these changes?", { default: true })) {
  // …
}
```

```text
Apply these changes? (Y/n) y
```

## Which function to use

- **`confirm`** asks a `y/n` question and owns its input stream (stdin by default) while it runs. Use it when nothing else in your CLI reads keys at that moment.
- **`latinLetter`** maps one typed character to the Latin letter of its key. Use it when your interface already reads keys: Ink, a TUI framework, your own raw-mode loop, or letter shortcuts beyond `y/n`.

In Ink:

```tsx
import { latinLetter } from "@den-ai/yeah-no";
import { useInput } from "ink";

useInput((input) => {
  if (latinLetter(input) === "y") approve();
  if (latinLetter(input) === "n") reject();
});
```

In your own raw-mode loop, with shortcuts:

```ts
import { latinLetter } from "@den-ai/yeah-no";

process.stdin.setRawMode(true);
process.stdin.on("data", (chunk) => {
  for (const char of chunk.toString()) {
    switch (latinLetter(char)) {
      case "q":
        return quit(); // й on Russian
      case "d":
        return showDetails(); // в on Russian, δ on Greek
    }
  }
});
```

## `confirm(question, options?)`

Prints the question with its choices and resolves to `true` or `false`.

| Option     | Value                             | Effect                                                                                  |
| ---------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| `default`  | `true`, `false`, or left out      | Shows `(Y/n)`, `(y/N)` or `(y/n)`. `Enter` picks the default; with none, it asks again. |
| `submit`   | `"key"` (default) or `"enter"`    | `"key"` answers on one key. `"enter"` shows the letter and answers on `Enter`.          |
| `input`    | a readable stream                 | The stream the answer is read from. Default: `process.stdin`.                           |
| `output`   | a writable stream                 | The stream the question is printed to. Default: `process.stdout`.                       |
| `brackets` | `"round"` (default) or `"square"` | `"square"` shows `[Y/n]`, `[y/N]` or `[y/n]`.                                           |

- The `Y` and `N` keys answer on every layout in the tables: `н` and `т` on Russian, `υ` and `ν` on Greek. In an SSH session, some keys on Armenian and Arabic ask to switch the layout instead ([Over SSH](#over-ssh)).
- `submit: "enter"` is for a prompt before a step a stray key must not start. A second `y` or `n` replaces the letter, and `Backspace` clears it.
- Any other key prints `Press y or n.` and asks again. A letter of a layout outside the tables prints `Press y or n. A non-Latin layout types another letter, so switch to a Latin layout.`
- `Ctrl-C` puts the terminal back into normal mode and sends `SIGINT` to the process, so your own `SIGINT` handlers run. With none, the process ends as `Ctrl-C` always ends it.
- When `input` is not a terminal (a pipe, CI), `confirm` reads a line. `y`, `yes`, `n` or `no` answers, typed on any layout in the tables, and an empty line picks the default. Input that ends with no answer gives the default, or rejects when there is none.

A CLI that reads data from stdin asks on the terminal opened apart:

```ts
import { openSync } from "node:fs";
import { text } from "node:stream/consumers";
import { ReadStream } from "node:tty";
import { confirm } from "@den-ai/yeah-no";

const files = (await text(process.stdin)).split("\n").filter(Boolean);
const tty = new ReadStream(openSync("/dev/tty", "r")); // macOS and Linux
const remove = await confirm(`Delete ${files.length} files?`, {
  input: tty,
  output: process.stderr,
});
tty.destroy();
```

On Bun the process does not exit after `tty.destroy()`, because of a Bun bug ([oven-sh/bun#47964](https://github.com/oven-sh/bun/issues/47964)); Node exits.

## `latinLetter(char)`

Returns the Latin letter of the key that typed `char`, or `undefined`.

```ts
latinLetter("н"); // "y": the Y key on Russian
latinLetter("Т"); // "n": a capital gives the lowercase letter
latinLetter("Y"); // "y": a Latin letter gives itself
latinLetter("1"); // undefined
```

A key that types punctuation on a layout (`Q` types `;` on Greek) has no letter to map, so `latinLetter` returns `undefined` for it.

## Layouts

The default layout of Arabic, Armenian, Belarusian, Georgian, Greek, Hebrew, Russian and Ukrainian, on macOS, Windows and Linux.

Arabic and Armenian put other letters on the `Y` and `N` keys on macOS than on Windows and Linux; see [ADR 0001](docs/adr/0001-tables-from-cldr-one-per-platform.md).

The tables are generated from the keyboard data of [Unicode CLDR](https://github.com/unicode-org/cldr/tree/release-43/keyboards) for macOS and Windows and of [xkeyboard-config](https://gitlab.freedesktop.org/xkeyboard-config/xkeyboard-config) for Linux, one per platform, picked by `process.platform`. No letter is typed by hand. A letter that two layouts of one platform put on different keys is left out, because the letter alone cannot tell which layout typed it, so that key asks to switch the layout and never answers wrong. [docs/limitations.md](docs/limitations.md) lists what the tables do not cover.

### Over SSH

The layout is on the machine the person types on, and your CLI sees only its own machine. So in an SSH session (`SSH_CONNECTION` is set), a letter that macOS, Windows and Linux put on different keys has no answer: `latinLetter` returns `undefined`, and `confirm` asks to switch to a Latin layout. This covers the `Y` and `N` keys on Armenian and the `N` key on Arabic. The other layouts answer as they do without SSH.

`SSH_CONNECTION` can be missing or old, and an Armenian or Arabic letter can then give a wrong answer, or ask to switch the layout with no need:

- `sudo` removes it by default. `Defaults env_keep += "SSH_CONNECTION"` in the `sudoers` file keeps it.
- A shell in `tmux` keeps the value it started with, so a shell opened before you connected does not have it. A new window or pane does.

## Requirements

Node 22 or later, or Bun. ESM only, with types. No dependencies.

## Development

- `bun run test`: runs every test, the prompt tests in a pseudo-terminal on Node and on Bun included, and fails on code no test runs ([checks/tests/README.md](checks/tests/README.md)); `bunx vitest run tests/confirm.test.ts` runs one file.
- `bun run lint`: checks formatting and lint rules with Biome, fails on a comment wrapped over several lines, and checks the workflow files for security faults with zizmor, which the first run downloads ([checks/lint/README.md](checks/lint/README.md)).
- `bun run format`: writes the formatting, then joins each wrapped comment onto one line.
- `bun run typecheck`: type-checks `src`, `tests`, `scripts` and the Vitest config.
- `bun run build`: writes the published files to `dist/`.
- `bun run generate-tables`: downloads the CLDR layout files and writes the tables again; `bun scripts/generate-tables.ts --check` fails when the tables differ from CLDR.
- `bun install` runs `prepare`, which turns on the git hooks; the `githook:*` scripts are what the hooks run.
