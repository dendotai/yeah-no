import { tables } from "./tables.generated.js";

export type TablePlatform = keyof typeof tables;

// Windows and Linux share the Windows layouts: Linux default layouts put the same letters on the letter keys (ADR 0001).
export function tablePlatform(platform: string = process.platform): TablePlatform {
  return platform === "darwin" ? "darwin" : "win32";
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
