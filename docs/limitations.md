# Limitations

What this project does not do, each entry with the reason why it is accepted. A gap found during work is fixed, opened as an issue, or accepted by the user; only an accepted one goes here. A change that removes a limitation deletes its entry.

- **The tables hold only the default layout of each language, on Mac, Windows and Linux.** Variants such as Mac "Russian – PC" and the phonetic layouts are left out. A phonetic layout puts letters on other keys (`н` on N, not Y), and with it in the table, `н` would be dropped for every Russian user. Mac "Russian – PC" types the same letters as Mac "Russian" on the letter keys, so it is not needed.
- **On Bun, a CLI that asks on a terminal opened apart from stdin does not exit after `tty.destroy()`.** A Bun bug leaves a read pending on a `tty.ReadStream` destroyed outside its `data` callback ([oven-sh/bun#47964](https://github.com/oven-sh/bun/issues/47964)), and `confirm` cannot destroy a stream the CLI opened. Accepted because the fault is in Bun and Node exits; this entry goes when Bun fixes the bug.
