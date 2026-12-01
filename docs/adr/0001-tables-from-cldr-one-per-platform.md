# Tables come from CLDR release-43 and xkeyboard-config, one per platform

The table that maps a typed letter to the Latin letter of its key is generated from the per-platform keyboard files of Unicode CLDR at tag `release-43`, the last release that ships them (from `release-44` on, `keyboards/` holds only the new 3.0 format, which has none of these layouts). The files describe macOS 10.9 and Windows, yet their Mac files match today's macOS on all 26 letter keys of every layout we checked through `UCKeyTranslate`, and letter keys of a default layout do not move. Linux gets its layouts from xkeyboard-config, so its table is generated from the default section of each layout's `symbols/<code>` file at a pinned xkeyboard-config tag, with its `include` lines followed; those layouts differ from Windows on a few letter keys (Greek `Shift+W` types `Σ`, Georgian and Arabic type more letters with `Shift`). The script runs on any machine, CI included, and nothing of the data source ships.

A terminal sends only the letter, never the key, and the library cannot see which layout is on. Two layouts can put one letter on different keys: on Mac Armenian the Y key types `յ`, while Windows Armenian puts `յ` on V and types `ո` on Y; Arabic N types `ر` on Mac and `ى` on Windows. So there is one table per platform, picked by `process.platform`: Mac layouts on macOS, Windows layouts on Windows, and xkeyboard-config layouts on Linux and other Unix systems. A letter that two layouts of one platform put on different keys is left out of that platform's table, so its key shows the "switch to a Latin layout" message instead of a wrong answer.

## Considered options

- A one-time Swift script on a Mac calling `UCKeyTranslate`: current macOS data, but no source for Windows, and it reruns only on a Mac.
- One table for all platforms with every conflicting letter left out: almost all of Armenian and the Arabic N key would show the message everywhere.
- One table with the Mac key winning each conflict: Windows Armenian and Windows Arabic would answer wrong.

## Consequences

- A Mac user connected over SSH to a Linux machine gets the Linux table, so Mac Armenian and the Mac Arabic N key show the message there.
