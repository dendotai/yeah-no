import { createInterface } from "node:readline";
import { latinLetter } from "./latin-letter.js";

export type ConfirmOptions = {
  /** The answer Enter gives, shown as the capital letter: `(Y/n)` for `true`, `(y/N)` for `false`. With none, the prompt shows `(y/n)` and Enter asks again. */
  default?: boolean;
  /** `"key"` (the default) answers on one key. `"enter"` shows the letter after the question, and Enter answers with it. */
  submit?: "key" | "enter";
};

export const PRESS_Y_OR_N = "Press y or n.";
export const SWITCH_LAYOUT =
  "Press y or n. A non-Latin layout types another letter, so switch to a Latin layout.";

const CTRL_C = "\x03";
const BACKSPACES = new Set(["\x7f", "\b"]);
const ENTERS = new Set(["\r", "\n"]);

function hint(input: string): string {
  // A letter that is not Latin and not in the table comes from a layout outside the table, so the hint names the layout.
  return /^\p{L}$/u.test(input) && latinLetter(input) === undefined ? SWITCH_LAYOUT : PRESS_Y_OR_N;
}

function choices(defaultAnswer: boolean | undefined): string {
  if (defaultAnswer === undefined) return "(y/n)";
  return defaultAnswer ? "(Y/n)" : "(y/N)";
}

function answerOf(letter: string | undefined): boolean | undefined {
  if (letter === "y") return true;
  if (letter === "n") return false;
  return undefined;
}

/**
 * Asks a y/n question and returns the answer. The y and n keys answer on every layout in the table (`н` and `т` on Russian).
 * It owns stdin while it runs. Ctrl-C puts the terminal back into normal mode and sends SIGINT to the process.
 * When stdin is not a terminal, it reads a line: `y`, `yes`, `n` or `no` answers, and an empty line gives the default.
 */
export function confirm(question: string, options: ConfirmOptions = {}): Promise<boolean> {
  const prompt = `${question} ${choices(options.default)} `;
  return process.stdin.isTTY
    ? readKeys(prompt, options.default, options.submit ?? "key")
    : readLines(prompt, options.default);
}

function readKeys(
  prompt: string,
  defaultAnswer: boolean | undefined,
  submit: "key" | "enter",
): Promise<boolean> {
  const { stdin, stdout } = process;
  return new Promise((resolve) => {
    let pending: boolean | undefined;

    const stop = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    const answer = (value: boolean) => {
      stop();
      stdout.write(submit === "key" ? `${value ? "y" : "n"}\n` : "\n");
      resolve(value);
    };
    const askAgain = (message: string) => {
      stdout.write(`\n${message}\n${prompt}${pending === undefined ? "" : pending ? "y" : "n"}`);
    };

    const onData = (chunk: Buffer | string) => {
      const text = chunk.toString();
      // An escape sequence (an arrow key, a function key) is one key, not letters.
      if (text.startsWith("\x1b")) return;
      for (const input of text) {
        if (input === CTRL_C) {
          stop();
          stdout.write("\n");
          process.kill(process.pid, "SIGINT");
          return;
        }
        if (ENTERS.has(input)) {
          const value = submit === "enter" ? (pending ?? defaultAnswer) : defaultAnswer;
          if (value === undefined) askAgain(PRESS_Y_OR_N);
          else {
            if (submit === "enter" && pending === undefined) stdout.write(value ? "y" : "n");
            answer(value);
            return;
          }
          continue;
        }
        if (submit === "enter" && BACKSPACES.has(input)) {
          if (pending !== undefined) stdout.write("\b \b");
          pending = undefined;
          continue;
        }
        const value = answerOf(latinLetter(input));
        if (value === undefined) {
          askAgain(hint(input));
          continue;
        }
        if (submit === "key") {
          answer(value);
          return;
        }
        if (pending !== undefined) stdout.write("\b");
        stdout.write(value ? "y" : "n");
        pending = value;
      }
    };

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

function readLines(prompt: string, defaultAnswer: boolean | undefined): Promise<boolean> {
  const lines = createInterface({ input: process.stdin, output: process.stdout, terminal: false });
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (value: boolean) => {
      settled = true;
      lines.close();
      resolve(value);
    };
    lines.on("line", (line) => {
      // Each character maps through the table, so `т` and `тщ` (no, typed on Russian) answer too.
      const typed = [...line.trim()]
        .map((char) => latinLetter(char) ?? char)
        .join("")
        .toLowerCase();
      if (typed === "" && defaultAnswer !== undefined) return settle(defaultAnswer);
      if (typed === "y" || typed === "yes") return settle(true);
      if (typed === "n" || typed === "no") return settle(false);
      process.stdout.write(`${hint(line.trim())}\n${prompt}`);
    });
    lines.on("close", () => {
      if (settled) return;
      if (defaultAnswer !== undefined) resolve(defaultAnswer);
      else reject(new Error("stdin ended before a y or n answer"));
    });
    process.stdout.write(prompt);
  });
}
