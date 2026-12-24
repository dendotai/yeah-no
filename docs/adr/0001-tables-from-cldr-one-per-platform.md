---
status: accepted
---

# A typed letter gets its key from tables generated from CLDR and xkeyboard-config, one per platform

## Context and Problem Statement

A terminal sends only the letter, never the key, and the library cannot see which layout is on. So it needs a table that maps a typed letter to the Latin letter of its key: where does the data come from?

Two layouts can put one letter on different keys: on Mac Armenian the Y key types `յ`, while Windows Armenian puts `յ` on V and types `ո` on Y; Arabic N types `ر` on Mac and `ى` on Windows. So the table also needs a rule for a letter with two keys.

## Considered Options

- **Tables generated from CLDR `release-43` and xkeyboard-config, one per platform**
- **A one-time Swift script on a Mac that calls `UCKeyTranslate`**: current macOS data, but no source for Windows, and it reruns only on a Mac.
- **One table for all platforms with every conflicting letter left out**: almost all of Armenian and the Arabic N key would show the "switch to a Latin layout" message everywhere.
- **One table with the Mac key winning each conflict**: Windows Armenian and Windows Arabic would answer wrong.
- **The Windows table on Linux too**: the default Linux layouts differ from Windows on a few letter keys, so Greek `Shift+W` (`Σ`) gives `s`, and some Georgian and Arabic letters give nothing ([#10](https://github.com/dendotai/yeah-no/issues/10)).
- **The layout read from the operating system at run time, through `koffi`**: a 3 MB native module whose install script bun blocks, so every install prints `Blocked 1 postinstall` ([#1](https://github.com/dendotai/yeah-no/issues/1)).
- **A table written by hand**: easy to get wrong; one such table mapped `у` to yes and `н` to no, so the Y key on Russian answered no ([#1](https://github.com/dendotai/yeah-no/issues/1)).

## Decision Outcome

Chosen option: "Tables generated from CLDR `release-43` and xkeyboard-config, one per platform", because the two sources cover macOS, Windows and Linux, the script runs on any machine, CI included, nothing of the data source ships, and a letter alone cannot tell which platform's layout typed it.

- **macOS and Windows** come from the per-platform keyboard files of Unicode CLDR at tag `release-43`, the last release that ships them: from `release-44` on, `keyboards/` holds only the new 3.0 format, which has none of these layouts. The files describe macOS 10.9 and Windows, yet their Mac files match today's macOS on all 26 letter keys of every layout checked through `UCKeyTranslate`, and letter keys of a default layout do not move.
- **Linux** gets its layouts from xkeyboard-config, so its table comes from the default section of each layout's `symbols/<code>` file at a pinned xkeyboard-config tag, with its `include` lines followed. Those layouts differ from Windows on a few letter keys: Greek `Shift+W` types `Σ`, and Georgian and Arabic type more letters with `Shift`.
- **`process.platform` picks the table**: Mac layouts on macOS, Windows layouts on Windows, and xkeyboard-config layouts on Linux and other Unix systems.
- **A letter that two layouts of one platform put on different keys** is left out of that platform's table.
- **In an SSH session** (`SSH_CONNECTION` is set), a letter that the three tables put on different keys has no answer, because the person types on another machine, whose platform the library cannot see.

### Consequences

- Good, because a letter left out makes its key show the "switch to a Latin layout" message instead of a wrong answer.
- Bad, because over SSH the Y and N keys of Armenian and the N key of Arabic show that message on every platform, also when both machines have the same one.
- Bad, because over SSH a letter that is left out of one table, and that the other tables put on one key, still gets that key: `и` is on S on Mac Ukrainian, and a Linux machine reads it as `b`. No such letter is on a Y or N key.
- Bad, because a process that does not have the connection's `SSH_CONNECTION` (under `sudo`, or in a `tmux` shell that is older than the connection) reads the table of its own machine.
