import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

const SCRIPT = join(import.meta.dirname, "../scripts/generate-tables.ts");
const FAKE_SITES = join(import.meta.dirname, "fixtures/fake-layout-sites.mjs");

const xkb = (body: string, start = 'default xkb_symbols "basic"') => `${start} {\n${body}\n};\n`;
const cldr = (...keyMaps: string[]) => `<keyboard>${keyMaps.join("\n")}</keyboard>`;

const KEYSYMS = `
#define XK_space                         0x0020  /* U+0020 SPACE */
#define XK_Cyrillic_en                   0x06ce  /* U+043D CYRILLIC SMALL LETTER EN */
#define XK_Cyrillic_EN                   0x06ee  /* U+041D CYRILLIC CAPITAL LETTER EN */
#define XK_Greek_nu                      0x07ed  /* U+03BD GREEK SMALL LETTER NU */
`;

let root: string;
let sites: string;
const publish = (file: string, text: string) => writeFileSync(join(sites, file), text);

function generate(...args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["--import", FAKE_SITES, SCRIPT, ...args],
    { cwd: root, encoding: "utf8", env: { ...process.env, FAKE_LAYOUT_SITES: sites } },
  );
  return { status, stdout, stderr };
}

const TABLES = "src/tables.generated.ts";
const LAYOUTS = "tests/fixtures/layouts.generated.json";
const read = (file: string) => readFileSync(join(root, file), "utf8");

/** The tables the script writes. */
function tables(): Record<"darwin" | "win32" | "linux", Record<string, string>> {
  const { status, stderr } = generate();
  expect(status, stderr).toBe(0);
  return JSON.parse(
    read(TABLES)
      .replace(/^[\s\S]* = (?=\{)/, "")
      .replace(/;\s*$/, ""),
  );
}

// Every layout file exists and types no letter; a test publishes the ones it is about.
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "generate-tables-"));
  sites = join(root, "sites");
  for (const directory of ["sites", "src", "tests/fixtures"])
    mkdirSync(join(root, directory), { recursive: true });
  for (const language of ["ru", "uk", "be", "ka", "el", "he", "ar", "hy"])
    for (const platform of ["osx", "windows"]) publish(`${language}-t-k0-${platform}.xml`, cldr());
  for (const file of ["ru", "ua", "by", "ge", "gr", "il", "ara", "am"]) publish(file, xkb(""));
  publish("keysymdef.h", KEYSYMS);
});

describe("the macOS and Windows tables", () => {
  test("a letter gets the Latin letter of its key, from the layers with no modifier, Shift or Caps Lock", () => {
    publish(
      "ru-t-k0-osx.xml",
      cldr(
        '<keyMap><map iso="D06" to="н"/></keyMap>',
        '<keyMap modifiers="shift caps"><map iso="D06" to="Н"/></keyMap>',
        '<keyMap modifiers="opt+shift opt"><map iso="D06" to="њ"/></keyMap>',
      ),
    );
    publish("ru-t-k0-windows.xml", cldr('<keyMap><map iso="B06" to="т"/></keyMap>'));
    expect(tables()).toEqual({ darwin: { Н: "y", н: "y" }, win32: { т: "n" }, linux: {} });
  });

  test("a digit, a sign, a Latin letter and a key that is no letter key are left out", () => {
    publish(
      "el-t-k0-osx.xml",
      cldr(
        `<keyMap>
          <map iso="D01" to=";"/> <map iso="D02" to="w"/> <map iso="D03" to="&amp;"/> <map iso="D04" to="1"/>
          <map iso="D11" to="ε"/> <map iso="B06" to="ν"/>
        </keyMap>`,
      ),
    );
    expect(tables().darwin).toEqual({ ν: "n" });
  });

  test("a letter written as a code is read as the letter", () => {
    publish(
      "he-t-k0-windows.xml",
      cldr('<keyMap><map iso="D06" to="\\u{5D8}"/><map iso="B06" to="&#x5DE;"/></keyMap>'),
    );
    expect(tables().win32).toEqual({ ט: "y", מ: "n" });
  });

  test("a letter on two keys of one platform is left out of its table, and stays in the list of layouts", () => {
    publish("hy-t-k0-osx.xml", cldr('<keyMap><map iso="D06" to="յ"/></keyMap>'));
    publish("hy-t-k0-windows.xml", cldr('<keyMap><map iso="B04" to="յ"/></keyMap>'));
    publish("ka-t-k0-windows.xml", cldr('<keyMap><map iso="B05" to="յ"/></keyMap>'));
    expect(tables()).toEqual({ darwin: { յ: "y" }, win32: {}, linux: {} });
    expect(JSON.parse(read(LAYOUTS))).toContainEqual({
      file: "hy-t-k0-windows.xml",
      platform: "win32",
      keys: { v: ["յ"] },
    });
  });
});

describe("the Linux table", () => {
  test("a key names its letters by keysym, by U+ code or by number, and only its first two levels count", () => {
    publish(
      "ru",
      xkb(`
        key <AD06> { [ Cyrillic_en, Cyrillic_EN, Greek_nu ] };
        key <AB06> { symbols[Group1] = [ U0442, 0x01000422 ] };
        key <AD01> { [ NoKeysymHasThisName, space ] };
        key <SPCE> { [ Cyrillic_en ] };
        key <LVL3> { type = "ONE_LEVEL" };
      `),
    );
    const { linux } = tables();
    expect(linux).toEqual({ Н: "y", Т: "n", н: "y", т: "n" });
    // In the order of the alphabet, so a new layout changes only its own lines.
    expect(Object.keys(linux).join("")).toBe("НТнт");
    expect(JSON.parse(read(LAYOUTS))).toContainEqual({
      file: "symbols/ru",
      platform: "linux",
      keys: { y: ["н", "Н"], n: ["т", "Т"] },
    });
  });

  test("an included section comes first, and a later key replaces it but for its `any` and `NoSymbol` levels", () => {
    publish(
      "gr",
      xkb(`
        include "gr(simple)+by"
        key <AD06> { [ any, U03D2 ] };
        key <AB06> { [ U03BD, NoSymbol ] };
      `) +
        xkb(
          "key <AD06> { [ U03C5, U03A5 ] };\nkey <AB06> { [ U03BC, U039D ] };",
          'xkb_symbols "simple"',
        ),
    );
    // With no section flagged as default, the first one counts.
    publish(
      "by",
      xkb("key <AD02> { [ U045E ] };", 'xkb_symbols "first"') +
        xkb("key <AD02> { [ U0446 ] };", 'xkb_symbols "second"'),
    );
    expect(tables().linux).toEqual({ ϒ: "y", υ: "y", ν: "n", Ν: "n", ў: "w" });
  });

  test.each([
    ["names", 'include "level3(gone)"', "xkeyboard-config has no section gone"],
    ["needs", 'include "level3"', "xkeyboard-config has no section default"],
  ])("fails when a file lacks the section an include %s", (_, include, message) => {
    publish("il", xkb(include));
    publish("level3", "");
    const { status, stderr } = generate();
    expect(status).toBe(1);
    expect(stderr).toContain(message);
  });
});

test("a layout file that cannot be downloaded is named, and nothing is written", () => {
  rmSync(join(sites, "uk-t-k0-osx.xml"));
  const { status, stderr } = generate();
  expect(status).toBe(1);
  expect(stderr).toMatch(/https:\S+\/osx\/uk-t-k0-osx\.xml: HTTP 404/);
  expect(existsSync(join(root, TABLES))).toBe(false);
});

describe("--check", () => {
  test("passes when both files are what the layout files give", () => {
    generate();
    expect(generate("--check")).toEqual({ status: 0, stdout: "", stderr: "" });
  });

  test("fails on a file that differs, names it and leaves it as it is", () => {
    generate();
    writeFileSync(join(root, TABLES), "edited by hand");
    const { status, stderr } = generate("--check");
    expect(status).toBe(1);
    expect(stderr).toMatch(
      /^src\/tables\.generated\.ts differs from .*: run `bun run generate-tables`\.\n$/,
    );
    expect(read(TABLES)).toBe("edited by hand");
  });
});
