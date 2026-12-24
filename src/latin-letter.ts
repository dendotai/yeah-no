import { tables } from "./tables.generated.js";

export type TablePlatform = keyof typeof tables;

// Each platform has its own table (ADR 0001); another Unix uses Linux's, because it takes its layouts from xkeyboard-config too.
export function tablePlatform(platform: string = process.platform): TablePlatform {
  if (platform === "darwin" || platform === "win32") return platform;
  return "linux";
}

// The SSH server sets it. `SSH_CLIENT` and `SSH_TTY` stay unread: the server sets them beside it, and tmux refreshes only this one when a client attaches.
function inSshSession(): boolean {
  return Boolean(process.env.SSH_CONNECTION);
}

function onDifferentKeys(char: string): boolean {
  const letters = Object.values(tables).flatMap((table) => table[char] ?? []);
  return new Set(letters).size > 1;
}

export function latinLetterOn(
  char: string,
  platform: TablePlatform,
  overSsh = false,
): string | undefined {
  if (/^[a-zA-Z]$/.test(char)) return char.toLowerCase();
  // Over SSH the layout is on the machine the person types on, whose platform is unknown here.
  if (overSsh && onDifferentKeys(char)) return undefined;
  return tables[platform][char];
}

/**
 * Returns the Latin letter of the key that typed `char`: `"y"` for `"н"` on a Russian layout, the lowercase letter for a capital, a Latin letter itself in lowercase.
 * Returns `undefined` for anything else: a digit, punctuation, or a letter of a layout outside the table; in an SSH session, also for a letter that macOS, Windows and Linux put on different keys.
 */
export function latinLetter(char: string): string | undefined {
  return latinLetterOn(char, tablePlatform(), inSshSession());
}
