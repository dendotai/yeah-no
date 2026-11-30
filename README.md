# yeah-no

A y/n prompt for Node and Bun CLIs that works on any keyboard layout, and the lookup it is built on.

On a Russian layout the Y key types `н`, and a terminal sends only that letter, never the key. So a prompt that waits for `y` ignores a user who pressed Y. `@den-ai/yeah-no` maps `н` back to `y` from a table of real layout data, with no native module and no install script.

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

- **`confirm`** when a y/n question is all your CLI asks at that moment, and nothing else reads stdin. It owns stdin while it runs.
- **`latinLetter`** when your interface already reads keys: Ink, a TUI framework, your own raw-mode loop, or letter shortcuts beyond y/n.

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

Prints the question with the choices and returns `true` or `false`.

- The y and n keys answer on every layout in the table: `н` and `т` on Russian, `υ` and `ν` on Greek.
- `default: true` shows `(Y/n)` and `default: false` shows `(y/N)`; Enter picks the default. With no default the prompt shows `(y/n)`, and Enter asks again.
- `submit: "key"` (the default) answers on one key. `submit: "enter"` shows the letter after the question and answers on Enter, for a prompt that guards a step a stray key must not start: a second y/n key replaces the letter, and Backspace clears it.
- A key outside the table prints "Press y or n. A non-Latin layout types another letter, so switch to a Latin layout." and asks again.
- Ctrl-C puts the terminal back into normal mode and sends SIGINT to the process, so your own SIGINT handlers run. With none, the process exits as Ctrl-C always ends it.
- When stdin is not a terminal (a pipe, CI), `confirm` reads a line: `y`, `yes`, `n` or `no` answers, typed on any layout in the table, and an empty line picks the default. Input that ends with no answer gives the default, or rejects when there is none.

## `latinLetter(char)`

Returns the Latin letter of the key that typed `char`, or `undefined`.

```ts
latinLetter("н"); // "y": the Y key on Russian
latinLetter("Т"); // "n": a capital gives the lowercase letter
latinLetter("Y"); // "y": a Latin letter gives itself
latinLetter("1"); // undefined
```

## Layouts

The default layout of Russian, Ukrainian, Belarusian, Georgian, Greek, Hebrew, Arabic and Armenian, on macOS and on Windows. Linux uses the Windows layouts, which put the same letters on the Y and N keys as its default layouts.

A key that types punctuation on a layout (Q types `;` on Greek) has no letter to map, so `latinLetter` returns `undefined` for it.

The tables come from the keyboard data of [Unicode CLDR](https://github.com/unicode-org/cldr/tree/release-43/keyboards), one table per platform, picked by `process.platform`. No letter is typed by hand. A letter that two layouts of one platform put on different keys is left out, because the letter alone cannot tell which layout typed it: its key then gets the "switch to a Latin layout" message, never a wrong answer. [ADR 0001](docs/adr/0001-tables-from-cldr-one-per-platform.md) records why, and [docs/limitations.md](docs/limitations.md) lists what the tables do not cover.

## Requirements

Node 22 or later, or Bun. ESM only, with types. No dependencies.
