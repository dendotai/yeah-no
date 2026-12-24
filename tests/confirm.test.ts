import { spawn } from "node:child_process";
import { constants } from "node:os";
import { PassThrough } from "node:stream";
import { text } from "node:stream/consumers";
import { setTimeout as sleep } from "node:timers/promises";
import * as pty from "node-pty";
import { describe, expect, test, vi } from "vitest";
import type { ConfirmOptions } from "../src/confirm.js";
import { confirm, PRESS_Y_OR_N, SWITCH_LAYOUT } from "../src/confirm.js";

const FIXTURES = `${import.meta.dirname}/fixtures`;
const ASK = `${FIXTURES}/ask.ts`;

// A CLI runs on Node or on Bun, and the two differ in how they read a terminal and when they run a signal listener.
const RUNTIMES = {
  Node: [process.execPath, "--import", `${FIXTURES}/js-names-ts.mjs`, ASK],
  Bun: ["bun", ASK],
};

async function until(check: () => boolean, what: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(10);
  }
}

describe.each(Object.entries(RUNTIMES))("on %s", (_, [program = "", ...programArgs]) => {
  // Runs the prompt in a pseudo-terminal, as a person at a terminal meets it, and types each key on its own.
  async function inTerminal(
    options: ConfirmOptions,
    keys: string[],
    env: Record<string, string> = {},
  ) {
    let output = "";
    let exit: { exitCode: number; signal?: number } | undefined;
    const terminal = pty.spawn(program, [...programArgs, JSON.stringify(options)], {
      env: { ...process.env, ...env },
      cols: 200,
      rows: 24,
    });
    terminal.onData((data) => {
      output += data;
    });
    terminal.onExit((event) => {
      exit = event;
    });
    try {
      await until(() => output.includes("Apply these changes?"), "the prompt");
      for (const key of keys) {
        const before = output.length;
        terminal.write(key);
        // The next key waits until the prompt has read this one, so each key arrives alone.
        await until(
          () => output.length > before || exit !== undefined,
          `the echo of ${JSON.stringify(key)}`,
        );
      }
      await until(() => exit !== undefined, "the end of the process");
    } finally {
      if (!exit) terminal.kill("SIGKILL");
    }
    return { output, exitCode: exit?.exitCode, signal: exit?.signal };
  }

  // Runs the prompt with stdin from a pipe, as in CI or `yes | cli`.
  async function throughPipe(options: ConfirmOptions, input: string) {
    const child = spawn(program, [...programArgs, JSON.stringify(options)]);
    const exited = new Promise<number | null>((resolve) => child.on("close", resolve));
    child.stdin.end(input);
    const [stdout, stderr] = await Promise.all([text(child.stdout), text(child.stderr)]);
    return { output: stdout + stderr, exitCode: await exited };
  }

  describe("one key answers (submit: key)", () => {
    test("the prompt shows the default as the capital letter", async () => {
      const yes = await inTerminal({ default: true }, ["y"]);
      const no = await inTerminal({ default: false }, ["y"]);
      const none = await inTerminal({}, ["y"]);
      expect([yes.output, no.output, none.output].map((o) => o.split("\r\n")[0])).toEqual([
        "Apply these changes? (Y/n) y",
        "Apply these changes? (y/N) y",
        "Apply these changes? (y/n) y",
      ]);
    });

    test("н answers yes and т answers no, as the Y and N keys on Russian", async () => {
      expect((await inTerminal({}, ["н"])).output).toContain("ANSWER=true");
      expect((await inTerminal({}, ["т"])).output).toContain("ANSWER=false");
    });

    test("υ and ν answer, as the Y and N keys on Greek", async () => {
      expect((await inTerminal({}, ["υ"])).output).toContain("ANSWER=true");
      expect((await inTerminal({}, ["ν"])).output).toContain("ANSWER=false");
    });

    test("a capital answers too", async () => {
      expect((await inTerminal({}, ["Н"])).output).toContain("ANSWER=true");
    });

    test("Enter picks the default", async () => {
      expect((await inTerminal({ default: true }, ["\r"])).output).toContain("ANSWER=true");
      expect((await inTerminal({ default: false }, ["\r"])).output).toContain("ANSWER=false");
    });

    test("with no default, Enter asks again", async () => {
      const run = await inTerminal({}, ["\r", "n"]);
      expect(run.output).toContain(PRESS_Y_OR_N);
      expect(run.output).toContain("ANSWER=false");
    });

    test("a letter outside the table asks to switch the layout, then a y answers", async () => {
      const run = await inTerminal({}, ["あ", "y"]);
      expect(run.output).toContain(SWITCH_LAYOUT);
      expect(run.output).toContain("ANSWER=true");
    });

    test("over SSH, a letter that a Mac and a Linux machine type with different keys asks to switch the layout", async () => {
      const run = await inTerminal({}, ["إ", "n"], {
        SSH_CONNECTION: "192.0.2.1 50000 192.0.2.2 22",
      });
      expect(run.output).toContain(SWITCH_LAYOUT);
      expect(run.output).toContain("ANSWER=false");
    });

    test("a Latin key other than y and n asks again", async () => {
      const run = await inTerminal({}, ["x", "y"]);
      expect(run.output).toContain(`\r\n${PRESS_Y_OR_N}\r\n`);
      expect(run.output).not.toContain(SWITCH_LAYOUT);
      expect(run.output).toContain("ANSWER=true");
    });
  });

  describe("Enter answers (submit: enter)", () => {
    test("a y/n key shows its letter, and Enter answers with it", async () => {
      const run = await inTerminal({ submit: "enter" }, ["н", "\r"]);
      expect(run.output).toContain("Apply these changes? (y/n) y");
      expect(run.output).toContain("ANSWER=true");
    });

    test("a y/n key alone does not answer", async () => {
      const run = await inTerminal({ submit: "enter", default: true }, ["т", "т", "\r"]);
      expect(run.output).toContain("ANSWER=false");
    });

    test("a second y/n key replaces the letter", async () => {
      const run = await inTerminal({ submit: "enter" }, ["y", "n", "\r"]);
      expect(run.output).toContain("ANSWER=false");
    });

    test("Backspace clears the letter, and Enter then picks the default", async () => {
      const run = await inTerminal({ submit: "enter", default: true }, ["n", "\x7f", "\r"]);
      expect(run.output).toContain("ANSWER=true");
    });

    test("Enter shows the default it picks", async () => {
      const run = await inTerminal({ submit: "enter", default: false }, ["\r"]);
      expect(run.output).toContain("Apply these changes? (y/N) n\r\nANSWER=false");
    });

    test("another key asks again and keeps the letter", async () => {
      for (const [letter, value] of [
        ["y", true],
        ["n", false],
      ] as const) {
        const run = await inTerminal({ submit: "enter" }, [letter, "x", "\r"]);
        expect(run.output).toContain(
          `${PRESS_Y_OR_N}\r\nApply these changes? (y/n) ${letter}\r\nANSWER=${value}`,
        );
      }
    });

    test("Enter with no letter and no default asks again", async () => {
      const run = await inTerminal({ submit: "enter" }, ["\r", "y", "\r"]);
      expect(run.output).toContain(PRESS_Y_OR_N);
      expect(run.output).toContain("ANSWER=true");
    });
  });

  describe("Ctrl-C", () => {
    for (const submit of ["key", "enter"] as const) {
      test(`with no handler, the process ends on SIGINT (submit: ${submit})`, async () => {
        const run = await inTerminal({ submit }, ["\x03"]);
        expect(run.output).not.toContain("ANSWER=");
        expect(run.signal).toBe(constants.signals.SIGINT);
      });
    }

    test("the CLI's own SIGINT handler runs", async () => {
      const run = await inTerminal({}, ["\x03"], { HANDLE_SIGINT: "1" });
      expect(run.output).toContain("HANDLER RAN");
      expect(run.exitCode).toBe(7);
    });

    test("a SIGINT handler that cleans up for more than a second gets the time it needs", async () => {
      const run = await inTerminal({}, ["\x03"], {
        HANDLE_SIGINT: "1",
        CLEANUP_MS: "1200",
      });
      expect(run.output).toContain("CLEANED UP");
      expect(run.exitCode).toBe(7);
    });
  });

  describe("stdin is not a terminal", () => {
    test("a line of y, yes, n or no answers", async () => {
      const answers = await Promise.all(
        ["y\n", "yes\n", "n\n", "no\n"].map(async (line) => (await throughPipe({}, line)).output),
      );
      expect(answers.map((o) => o.match(/ANSWER=\w+/)?.[0])).toEqual([
        "ANSWER=true",
        "ANSWER=true",
        "ANSWER=false",
        "ANSWER=false",
      ]);
    });

    test("letters typed on Russian answer: н for y, тщ for no", async () => {
      expect((await throughPipe({}, "н\n")).output).toContain("ANSWER=true");
      expect((await throughPipe({}, "тщ\n")).output).toContain("ANSWER=false");
    });

    test("an empty line picks the default", async () => {
      expect((await throughPipe({ default: true }, "\n")).output).toContain("ANSWER=true");
    });

    test("anything else asks again", async () => {
      const run = await throughPipe({}, "maybe\n1\nn\n");
      expect(run.output.split(PRESS_Y_OR_N)).toHaveLength(3);
      expect(run.output).toContain("ANSWER=false");
    });

    test("stdin that ends with no answer gives the default, or fails with no default", async () => {
      expect((await throughPipe({ default: false }, "")).output).toContain("ANSWER=false");
      const none = await throughPipe({}, "");
      expect(none.output).toContain("stdin ended before a y or n answer");
      expect(none.exitCode).not.toBe(0);
    });
  });
});

describe("input and output streams", () => {
  function streams(isTTY: boolean) {
    const input = Object.assign(new PassThrough(), isTTY ? { isTTY: true } : {});
    const output = new PassThrough();
    let printed = "";
    output.on("data", (chunk) => {
      printed += chunk.toString();
    });
    return { input, output, printed: () => printed };
  }

  async function untilPrinted(printed: () => string, text: string): Promise<void> {
    await until(() => printed().includes(text), JSON.stringify(text));
  }

  test("a terminal stream reads one key, and process.stdin and process.stdout stay untouched", async () => {
    const { input, output, printed } = streams(true);
    const stdoutWrite = vi.spyOn(process.stdout, "write");
    const stdinData = process.stdin.listenerCount("data");
    const stdinFlowing = process.stdin.readableFlowing;
    try {
      const answer = confirm("Apply these changes?", { input, output });
      await untilPrinted(printed, "Apply these changes? (y/n) ");
      expect(process.stdin.listenerCount("data")).toBe(stdinData);
      expect(process.stdin.readableFlowing).toBe(stdinFlowing);
      input.write("н");
      expect(await answer).toBe(true);
      expect(printed()).toBe("Apply these changes? (y/n) y\n");
      expect(stdoutWrite).not.toHaveBeenCalled();
    } finally {
      stdoutWrite.mockRestore();
    }
  });

  test("an arrow key is not an answer, and the prompt stays as it is", async () => {
    const { input, output, printed } = streams(true);
    const answer = confirm("Apply these changes?", { input, output });
    await untilPrinted(printed, "Apply these changes? (y/n) ");
    input.write("\x1b[A");
    input.write("y");
    expect(await answer).toBe(true);
    expect(printed()).toBe("Apply these changes? (y/n) y\n");
  });

  test("Backspace with no letter to clear leaves the prompt as it is", async () => {
    const { input, output, printed } = streams(true);
    const answer = confirm("Apply these changes?", { input, output, submit: "enter" });
    await untilPrinted(printed, "Apply these changes? (y/n) ");
    input.write("\x7f");
    input.write("y");
    input.write("\r");
    expect(await answer).toBe(true);
    expect(printed()).toBe("Apply these changes? (y/n) y\n");
  });

  test("raw mode is on before the prompt shows, so the terminal echoes no key typed after it, and off after the answer", async () => {
    const { input, output, printed } = streams(true);
    const steps: string[] = [];
    Object.assign(input, { setRawMode: (mode: boolean) => steps.push(`raw ${mode}`) });
    output.on("data", () => steps.push("print"));
    const answer = confirm("Apply these changes?", { input, output });
    await untilPrinted(printed, "Apply these changes? (y/n) ");
    input.write("y");
    await answer;
    expect(steps.slice(0, 2)).toEqual(["raw true", "print"]);
    expect(steps.filter((step) => step !== "print")).toEqual(["raw true", "raw false"]);
  });

  test("a stream that is not a terminal reads a line", async () => {
    const { input, output, printed } = streams(false);
    const answer = confirm("Apply these changes?", { input, output });
    await untilPrinted(printed, "Apply these changes? (y/n) ");
    input.write("тщ\n");
    expect(await answer).toBe(false);
  });

  test('brackets: "square" shows the choices in square brackets', async () => {
    const shown: string[] = [];
    for (const value of [true, false, undefined]) {
      const { input, output, printed } = streams(false);
      const answer = confirm("Apply these changes?", {
        input,
        output,
        brackets: "square",
        default: value,
      });
      await untilPrinted(printed, "? ");
      shown.push(printed());
      input.end("y\n");
      await answer;
    }
    expect(shown).toEqual([
      "Apply these changes? [Y/n] ",
      "Apply these changes? [y/N] ",
      "Apply these changes? [y/n] ",
    ]);
  });
});
