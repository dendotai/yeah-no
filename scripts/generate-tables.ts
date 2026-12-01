#!/usr/bin/env bun
// Writes src/tables.generated.ts and tests/fixtures/layouts.generated.json from the macOS and Windows keyboard files of Unicode CLDR and the Linux ones of xkeyboard-config, each at a pinned tag (ADR 0001).
//   bun scripts/generate-tables.ts           write both files
//   bun scripts/generate-tables.ts --check   exit 1 when either file differs from what the layout files give
import { readFileSync, writeFileSync } from "node:fs";

const CLDR_TAG = "release-43";

// The default layout of each language on each platform (docs/limitations.md): the CLDR file with no variant suffix.
const LANGUAGES = ["ru", "uk", "be", "ka", "el", "he", "ar", "hy"] as const;
const CLDR_PLATFORMS = { darwin: "osx", win32: "windows" } as const;
type CldrPlatform = keyof typeof CLDR_PLATFORMS;
type Platform = CldrPlatform | "linux";

// The Latin letter of each ISO key position on a US layout.
const LATIN_BY_ISO = new Map<string, string>([
  ..."qwertyuiop".split("").map((l, i) => [`D${String(i + 1).padStart(2, "0")}`, l] as const),
  ..."asdfghjkl".split("").map((l, i) => [`C${String(i + 1).padStart(2, "0")}`, l] as const),
  ..."zxcvbnm".split("").map((l, i) => [`B${String(i + 1).padStart(2, "0")}`, l] as const),
]);

const TABLES_PATH = new URL("../src/tables.generated.ts", import.meta.url);
const LAYOUTS_PATH = new URL("../tests/fixtures/layouts.generated.json", import.meta.url);

function decode(value: string): string {
  return value
    .replace(/\\u\{([0-9A-Fa-f]+)\}/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#x([0-9A-Fa-f]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// A keyMap counts when one of its modifier alternatives holds only Shift and Caps Lock: the layers that type letters. Option, AltGr, Ctrl and Cmd layers type symbols or shortcuts.
function typesLetters(modifiers: string | undefined): boolean {
  if (modifiers === undefined) return true;
  return modifiers
    .split(" ")
    .some((alternative) =>
      alternative.split("+").every((token) => /^(shift[LR]?|caps)\??$/.test(token)),
    );
}

// Only a single non-ASCII letter goes in a table: an ASCII character is what a US layout types on its own key, so mapping it would answer wrong on a Latin layout.
function isTableLetter(char: string): boolean {
  return /^\p{L}$/u.test(char) && (char.codePointAt(0) ?? 0) > 0x7f;
}

type Layout = { file: string; platform: Platform; keys: Record<string, string[]> };

async function readLayout(language: string, platform: CldrPlatform): Promise<Layout> {
  const file = `${language}-t-k0-${CLDR_PLATFORMS[platform]}.xml`;
  const url = `https://raw.githubusercontent.com/unicode-org/cldr/${CLDR_TAG}/keyboards/${CLDR_PLATFORMS[platform]}/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const xml = await response.text();
  const keys: Record<string, string[]> = {};
  for (const keyMap of xml.matchAll(
    /<keyMap(?: modifiers="(?<modifiers>[^"]*)")?>(?<maps>[\s\S]*?)<\/keyMap>/g,
  )) {
    const { modifiers, maps = "" } = keyMap.groups ?? {};
    if (!typesLetters(modifiers)) continue;
    for (const map of maps.matchAll(/<map iso="(?<iso>[A-E]\d\d)" to="(?<to>[^"]*)"/g)) {
      const latin = LATIN_BY_ISO.get(map.groups?.iso ?? "");
      const char = decode(map.groups?.to ?? "");
      if (!latin || !isTableLetter(char)) continue;
      const chars = keys[latin] ?? [];
      if (!chars.includes(char)) chars.push(char);
      keys[latin] = chars;
    }
  }
  return { file, platform, keys };
}

// Linux reads its layouts from xkeyboard-config, whose files name a character by its keysym (ADR 0001).
const XKB_TAG = "xkeyboard-config-2.49";
const XORGPROTO_TAG = "xorgproto-2026.1";
const XKB_FILES: Record<(typeof LANGUAGES)[number], string> = {
  ru: "ru",
  uk: "ua",
  be: "by",
  ka: "ge",
  el: "gr",
  he: "il",
  ar: "ara",
  hy: "am",
};

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

// keysymdef.h names each keysym and, in a comment, its Unicode character: `#define XK_Cyrillic_en 0x06ce  /* U+043D … */`.
async function readKeysyms(): Promise<Map<string, string>> {
  const header = await fetchText(
    `https://gitlab.freedesktop.org/xorg/proto/xorgproto/-/raw/${XORGPROTO_TAG}/include/X11/keysymdef.h`,
  );
  const keysyms = new Map<string, string>();
  for (const line of header.matchAll(
    /^#define XK_(\w+)\s+0x[0-9a-fA-F]+\s*\/\*\s*\(?U\+([0-9A-F]{4,6})/gm,
  )) {
    const [, name = "", hex = ""] = line;
    if (!keysyms.has(name)) keysyms.set(name, String.fromCodePoint(Number.parseInt(hex, 16)));
  }
  return keysyms;
}

function keysymChar(keysym: string, keysyms: Map<string, string>): string | undefined {
  const unicode = /^U([0-9A-Fa-f]{4,6})$/.exec(keysym)?.[1];
  if (unicode) return String.fromCodePoint(Number.parseInt(unicode, 16));
  const direct = /^0x0?1([0-9A-Fa-f]{6})$/.exec(keysym)?.[1];
  if (direct) return String.fromCodePoint(Number.parseInt(direct, 16));
  return keysyms.get(keysym);
}

const xkbFiles = new Map<string, string>();
async function readXkbFile(file: string): Promise<string> {
  const cached = xkbFiles.get(file);
  if (cached !== undefined) return cached;
  const text = await fetchText(
    `https://gitlab.freedesktop.org/xkeyboard-config/xkeyboard-config/-/raw/${XKB_TAG}/symbols/${file}`,
  );
  xkbFiles.set(file, text);
  return text;
}

// A section starts with `xkb_symbols "<name>" {` and ends with `};` at the start of a line; the file's default one carries the flag `default`.
function xkbSection(text: string, name: string | undefined): string {
  const sections = [...text.matchAll(/^([\w\s]*?)xkb_symbols\s+"([^"]+)"\s*\{([\s\S]*?)^\};/gm)];
  const section = name
    ? sections.find((s) => s[2] === name)
    : (sections.find((s) => /\bdefault\b/.test(s[1] ?? "")) ?? sections[0]);
  if (!section) throw new Error(`xkeyboard-config has no section ${name ?? "default"}`);
  return section[3] ?? "";
}

// Includes run in order and a later key replaces an earlier one, as xkbcomp merges them. Only levels 1 and 2 (no modifier, Shift) type letters.
async function readXkbKeys(
  file: string,
  name: string | undefined,
  keysyms: Map<string, string>,
  keys: Map<string, (string | undefined)[]>,
): Promise<void> {
  const body = xkbSection(await readXkbFile(file), name);
  for (const item of body.matchAll(/include\s+"([^"]+)"|key\s+<(\w+)>\s*\{([^}]*)\}/g)) {
    const [, include, key, definition = ""] = item;
    if (include) {
      for (const part of include.split(/[+|]/)) {
        const [, partFile = "", partName] = /^([\w-]+)(?:\(([^)]+)\))?/.exec(part.trim()) ?? [];
        if (partFile) await readXkbKeys(partFile, partName, keysyms, keys);
      }
      continue;
    }
    const levels = /\[([^\]]*)\]/.exec(definition.replace(/symbols\[Group\d\]\s*=/, ""))?.[1];
    if (!key || levels === undefined) continue;
    // `any` and `NoSymbol` in a level keep what an earlier include put there.
    const earlier = keys.get(key) ?? [];
    const merged = levels
      .split(",")
      .slice(0, 2)
      .map((keysym, level) =>
        /^(any|NoSymbol)$/.test(keysym.trim())
          ? earlier[level]
          : keysymChar(keysym.trim(), keysyms),
      );
    keys.set(key, merged);
  }
}

async function readXkbLayout(
  language: (typeof LANGUAGES)[number],
  keysyms: Map<string, string>,
): Promise<Layout> {
  const file = XKB_FILES[language];
  const xkbKeys = new Map<string, (string | undefined)[]>();
  await readXkbKeys(file, undefined, keysyms, xkbKeys);
  const keys: Record<string, string[]> = {};
  for (const [xkbKey, chars] of xkbKeys) {
    // An XKB key name is the ISO position with an A in front: <AD06> is D06.
    const latin = LATIN_BY_ISO.get(xkbKey.slice(1));
    if (!latin) continue;
    const letters = [
      ...new Set(chars.filter((char): char is string => char !== undefined && isTableLetter(char))),
    ];
    if (letters.length > 0) keys[latin] = letters;
  }
  return { file: `symbols/${file}`, platform: "linux", keys };
}

function buildTable(layouts: Layout[]): Record<string, string> {
  const latinByChar = new Map<string, Set<string>>();
  for (const layout of layouts) {
    for (const [latin, chars] of Object.entries(layout.keys)) {
      for (const char of chars) {
        const set = latinByChar.get(char) ?? new Set();
        set.add(latin);
        latinByChar.set(char, set);
      }
    }
  }
  // A letter on two keys of one platform's layouts is left out: the letter alone cannot tell which layout typed it (ADR 0001).
  const entries = [...latinByChar]
    .flatMap(([char, latins]) => (latins.size === 1 ? [[char, ...latins] as const] : []))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(entries);
}

const layouts: Layout[] = [];
for (const platform of Object.keys(CLDR_PLATFORMS) as CldrPlatform[]) {
  for (const language of LANGUAGES) layouts.push(await readLayout(language, platform));
}
const keysyms = await readKeysyms();
for (const language of LANGUAGES) layouts.push(await readXkbLayout(language, keysyms));

const PLATFORMS: Platform[] = ["darwin", "win32", "linux"];
const tables = Object.fromEntries(
  PLATFORMS.map((platform) => [
    platform,
    buildTable(layouts.filter((layout) => layout.platform === platform)),
  ]),
);

const tablesSource = `// Generated by scripts/generate-tables.ts from Unicode CLDR ${CLDR_TAG} and ${XKB_TAG}. Do not edit: run \`bun run generate-tables\`.
// For each platform, a letter typed on one of its layouts and the Latin letter of the same key.
export const tables: Readonly<Record<"darwin" | "win32" | "linux", Readonly<Record<string, string>>>> = ${JSON.stringify(tables, null, 2)};
`;
const layoutsSource = `${JSON.stringify(layouts, null, 2)}\n`;

if (process.argv.includes("--check")) {
  const stale = [
    [TABLES_PATH, tablesSource],
    [LAYOUTS_PATH, layoutsSource],
  ].filter(([path, source]) => readFileSync(path as URL, "utf8") !== source);
  for (const [path] of stale)
    console.error(
      `${(path as URL).pathname} differs from CLDR ${CLDR_TAG} and ${XKB_TAG}: run \`bun run generate-tables\`.`,
    );
  process.exit(stale.length === 0 ? 0 : 1);
}
writeFileSync(TABLES_PATH, tablesSource);
writeFileSync(LAYOUTS_PATH, layoutsSource);
console.log(`Wrote ${TABLES_PATH.pathname} and ${LAYOUTS_PATH.pathname}.`);
