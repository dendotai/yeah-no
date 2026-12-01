import { tables } from "./tables.generated.js";

export type TablePlatform = keyof typeof tables;

// Each platform has its own table (ADR 0001); another Unix uses Linux's, because it takes its layouts from xkeyboard-config too.
export function tablePlatform(platform: string = process.platform): TablePlatform {
  if (platform === "darwin" || platform === "win32") return platform;
  return "linux";
}

export function latinLetterOn(char: string, platform: TablePlatform): string | undefined {
  if (/^[a-zA-Z]$/.test(char)) return char.toLowerCase();
  return tables[platform][char];
}

/**
 * Returns the Latin letter of the key that typed `char`: `"y"` for `"н"` on a Russian layout, the lowercase letter for a capital, a Latin letter itself in lowercase.
 * Returns `undefined` for anything else: a digit, punctuation, or a letter of a layout outside the table.
 */
export function latinLetter(char: string): string | undefined {
  return latinLetterOn(char, tablePlatform());
}
