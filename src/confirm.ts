import { createInterface } from "node:readline";
import { latinLetter } from "./latin-letter.js";

/** Both fields are optional, because a test stream has neither. */
export type ConfirmInput = NodeJS.ReadableStream & {
  isTTY?: boolean;
  setRawMode?: (mode: boolean) => unknown;
};

export type ConfirmOptions = {
  /** The answer Enter gives, shown as the capital letter: `(Y/n)` for `true`, `(y/N)` for `false`. With none, the prompt shows `(y/n)` and Enter asks again. */
  default?: boolean;
  /** `"key"` (the default) answers on one key. `"enter"` shows the letter after the question, and Enter answers with it. */
  submit?: "key" | "enter";
  /** The stream the answer is read from; `process.stdin` by default. */
  input?: ConfirmInput;
  /** The stream the question is printed to; `process.stdout` by default. */
  output?: NodeJS.WritableStream;
  /** `"round"` (the default) shows `(Y/n)`; `"square"` shows `[Y/n]`. */
  brackets?: "round" | "square";
};

export const PRESS_Y_OR_N = "Press y or n.";
export const SWITCH_LAYOUT =
  "Press y or n. A non-Latin layout types another letter, so switch to a Latin layout.";

const CTRL_C = "\x03";
const BACKSPACES = new Set(["\x7f", "\b"]);
const ENTERS = new Set(["\r", "\n"]);

type Streams = { input: ConfirmInput; output: NodeJS.WritableStream };

function hint(input: string): string {
  // A letter that is not Latin and has no answer comes from a layout outside the table, or over SSH from a key that differs between platforms, so the hint names the layout.
  return /^\p{L}$/u.test(input) && latinLetter(input) === undefined ? SWITCH_LAYOUT : PRESS_Y_OR_N;
}

function choices(defaultAnswer: boolean | undefined, brackets: "round" | "square"): string {
  const letters = defaultAnswer === undefined ? "y/n" : defaultAnswer ? "Y/n" : "y/N";
  return brackets === "square" ? `[${letters}]` : `(${letters})`;
}

function answerOf(letter: string | undefined): boolean | undefined {
  if (letter === "y") return true;
  if (letter === "n") return false;
  return undefined;
}

/**
 * Asks a y/n question and returns the answer. The y and n keys answer on every layout in the table (`н` and `т` on Russian).
 * It owns `input` while it runs. Ctrl-C puts the terminal back into normal mode and sends SIGINT to the process.
 * When `input` is not a terminal, it reads a line: `y`, `yes`, `n` or `no` answers, and an empty line gives the default.
 */
export function confirm(question: string, options: ConfirmOptions = {}): Promise<boolean> {
  const streams = {
    input: options.input ?? process.stdin,
    output: options.output ?? process.stdout,
  };
  const prompt = `${question} ${choices(options.default, options.brackets ?? "round")} `;
  return streams.input.isTTY
    ? readKeys(streams, prompt, options.default, options.submit ?? "key")
    : readLines(streams, prompt, options.default);
}

function readKeys(
  { input, output }: Streams,
  prompt: string,
  defaultAnswer: boolean | undefined,
  submit: "key" | "enter",
): Promise<boolean> {
  return new Promise((resolve) => {
    let pending: boolean | undefined;

    const stop = () => {
      input.off("data", onData);
      input.setRawMode?.(false);
      input.pause();
    };
    const answer = (value: boolean) => {
      stop();
      output.write(submit === "key" ? `${value ? "y" : "n"}\n` : "\n");
      resolve(value);
    };
    const askAgain = (message: string) => {
      output.write(`\n${message}\n${prompt}${pending === undefined ? "" : pending ? "y" : "n"}`);
    };

    const onData = (chunk: Buffer | string) => {
      const text = chunk.toString();
      // An escape sequence (an arrow key, a function key) is one key, not letters.
      if (text.startsWith("\x1b")) return;
      for (const key of text) {
        if (key === CTRL_C) {
          stop();
          output.write("\n");
          // Node runs a SIGINT listener on a later turn of its event loop, and with input paused nothing keeps the loop alive, so the timer holds it open for the listener. With no listener, the signal ends the process at once.
          setTimeout(() => {}, 1000);
          process.kill(process.pid, "SIGINT");
          return;
        }
        if (ENTERS.has(key)) {
          const value = submit === "enter" ? (pending ?? defaultAnswer) : defaultAnswer;
          if (value === undefined) askAgain(PRESS_Y_OR_N);
          else {
            if (submit === "enter" && pending === undefined) output.write(value ? "y" : "n");
            answer(value);
            return;
          }
          continue;
        }
        if (submit === "enter" && BACKSPACES.has(key)) {
          if (pending !== undefined) output.write("\b \b");
          pending = undefined;
          continue;
        }
        const value = answerOf(latinLetter(key));
        if (value === undefined) {
          askAgain(hint(key));
          continue;
        }
        if (submit === "key") {
          answer(value);
          return;
        }
        if (pending !== undefined) output.write("\b");
        output.write(value ? "y" : "n");
        pending = value;
      }
    };

    // Raw mode first: the terminal echoes a key typed between the two calls, and `onData` writes it again
    input.setRawMode?.(true);
    output.write(prompt);
    input.resume();
    input.on("data", onData);
  });
}

function readLines(
  { input, output }: Streams,
  prompt: string,
  defaultAnswer: boolean | undefined,
): Promise<boolean> {
  const lines = createInterface({ input, output, terminal: false });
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
      output.write(`${hint(line.trim())}\n${prompt}`);
    });
    lines.on("close", () => {
      if (settled) return;
      if (defaultAnswer !== undefined) resolve(defaultAnswer);
      else reject(new Error("stdin ended before a y or n answer"));
    });
    output.write(prompt);
  });
}
