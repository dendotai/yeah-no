import { describe, expect, test } from "bun:test";
import { latinLetterOn, tablePlatform } from "../src/latin-letter.js";
import layouts from "./fixtures/layouts.generated.json";

type Layout = {
  file: string;
  platform: "darwin" | "win32" | "linux";
  keys: Record<string, string[]>;
};

// A letter on two keys of one platform's layouts is left out of that platform's table (ADR 0001).
function letterOnTwoKeys(char: string, platform: Layout["platform"]): boolean {
  const keys = new Set(
    (layouts as Layout[])
      .filter((layout) => layout.platform === platform)
      .flatMap((layout) =>
        Object.entries(layout.keys)
          .filter(([, chars]) => chars.includes(char))
          .map(([latin]) => latin),
      ),
  );
  return keys.size > 1;
}

describe("every letter key of every layout in the table", () => {
  for (const layout of layouts as Layout[]) {
    test(layout.file, () => {
      for (const [latin, chars] of Object.entries(layout.keys)) {
        for (const char of chars) {
          const expected = letterOnTwoKeys(char, layout.platform) ? undefined : latin;
          expect([char, latinLetterOn(char, layout.platform)]).toEqual([char, expected]);
        }
      }
    });
  }
});

describe("the Y and N keys answer on every layout", () => {
  const yAndN: [string, Layout["platform"], string, string][] = [
    ["Russian, Ukrainian, Belarusian", "darwin", "н", "т"],
    ["Russian, Ukrainian, Belarusian", "win32", "н", "т"],
    ["Georgian", "darwin", "ყ", "ნ"],
    ["Georgian", "win32", "ყ", "ნ"],
    ["Greek", "darwin", "υ", "ν"],
    ["Greek", "win32", "υ", "ν"],
    ["Hebrew", "darwin", "ט", "מ"],
    ["Hebrew", "win32", "ט", "מ"],
    ["Arabic", "darwin", "غ", "ر"],
    ["Arabic", "win32", "غ", "ى"],
    ["Armenian", "darwin", "յ", "ն"],
    ["Armenian", "win32", "ո", "լ"],
    ["Russian, Ukrainian, Belarusian", "linux", "н", "т"],
    ["Georgian", "linux", "ყ", "ნ"],
    ["Greek", "linux", "υ", "ν"],
    ["Hebrew", "linux", "ט", "מ"],
    ["Arabic", "linux", "غ", "ى"],
    ["Armenian", "linux", "ո", "լ"],
  ];
  for (const [name, platform, y, n] of yAndN) {
    test(`${name} on ${platform}`, () => {
      expect([latinLetterOn(y, platform), latinLetterOn(n, platform)]).toEqual(["y", "n"]);
    });
  }

  test("a capital gives the lowercase letter", () => {
    expect([latinLetterOn("Н", "darwin"), latinLetterOn("Т", "win32")]).toEqual(["y", "n"]);
  });
});

describe("characters outside the table", () => {
  test("a Latin letter gives itself in lowercase", () => {
    expect([latinLetterOn("y", "darwin"), latinLetterOn("N", "win32")]).toEqual(["y", "n"]);
  });

  test("digits, punctuation and letters of other scripts give undefined", () => {
    for (const char of ["1", "/", ";", " ", "é", "ש".repeat(2), "あ"]) {
      expect([char, latinLetterOn(char, "darwin")]).toEqual([char, undefined]);
    }
  });
});

// Over SSH the letter comes from a layout of the machine the person types on, which can have another table (ADR 0001).
describe("in an SSH session", () => {
  test("إ on Linux is not read as y, because the N key types it on a Mac", () => {
    expect(latinLetterOn("إ", "linux", true)).toBeUndefined();
  });

  test("no layout of any platform answers y or n with another key", () => {
    for (const host of ["darwin", "win32", "linux"] as const) {
      for (const layout of layouts as Layout[]) {
        for (const [latin, chars] of Object.entries(layout.keys)) {
          for (const char of chars) {
            const letter = latinLetterOn(char, host, true);
            const answers = letter === "y" || letter === "n";
            expect([host, layout.file, char, answers ? letter : latin]).toEqual([
              host,
              layout.file,
              char,
              latin,
            ]);
          }
        }
      }
    }
  });

  test("the Y and N keys still answer on Russian, Greek, Hebrew and Georgian", () => {
    const answers = [..."нтυνטמყნ"].map((char) => latinLetterOn(char, "linux", true));
    expect(answers.join("")).toBe("ynynynyn");
  });
});

test("each platform has its own table, and another Unix uses Linux's", () => {
  expect(
    ["darwin", "win32", "linux", "freebsd"].map((platform) => tablePlatform(platform)),
  ).toEqual(["darwin", "win32", "linux", "linux"]);
});

// Greek on Linux types Σ with Shift on both W and S, so Σ is left out; the Windows table alone put it on S.
test("Σ on Linux is not read as s", () => {
  expect(latinLetterOn("Σ", tablePlatform("linux"))).toBeUndefined();
});
