import { describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import type { ConfirmOptions } from "../src/confirm.js";
import { confirm, PRESS_Y_OR_N, SWITCH_LAYOUT } from "../src/confirm.js";

const ASK = new URL("./fixtures/ask.ts", import.meta.url).pathname;

type Run = { output: string; exitCode: number | null; signalCode: string | number | null };

async function until(check: () => boolean, what: string, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await Bun.sleep(10);
  }
}

// The prompt fixture bundled for Node, which runs a signal listener only on a later turn of its event loop.
async function askForNode(): Promise<string> {
  const outdir = mkdtempSync(join(tmpdir(), "yeah-no-"));
  const built = await Bun.build({ entrypoints: [ASK], target: "node", outdir });
  if (!built.success) throw new Error(built.logs.join("\n"));
  return join(outdir, "ask.js");
}

// Runs the prompt in a pseudo-terminal, as a person at a terminal meets it, and types each key on its own.
async function inTerminal(
  options: ConfirmOptions,
  keys: string[],
  env: Record<string, string> = {},
  command = ["bun", ASK],
): Promise<Run> {
  let output = "";
  const decoder = new TextDecoder();
  const proc = Bun.spawn([...command, JSON.stringify(options)], {
    env: { ...process.env, ...env },
    terminal: {
      cols: 200,
      rows: 24,
      data(_terminal, data) {
        output += decoder.decode(data);
      },
    },
  });
  await until(() => output.includes("Apply these changes?"), "the prompt");
  for (const key of keys) {
    const before = output.length;
    proc.terminal?.write(key);
    // The next key waits until the prompt has read this one, so each key arrives alone.
    await until(
      () => output.length > before || proc.exitCode !== null || proc.signalCode !== null,
      `the echo of ${JSON.stringify(key)}`,
    );
  }
  const timer = setTimeout(() => proc.kill("SIGKILL"), 5000);
  await proc.exited;
  clearTimeout(timer);
  return { output, exitCode: proc.exitCode, signalCode: proc.signalCode };
}

// Runs the prompt with stdin from a pipe, as in CI or `yes | cli`.
async function throughPipe(options: ConfirmOptions, input: string): Promise<Run> {
  const proc = Bun.spawn(["bun", ASK, JSON.stringify(options)], {
    stdin: new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const output =
    (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  await proc.exited;
  return { output, exitCode: proc.exitCode, signalCode: proc.signalCode };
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
      expect(run.signalCode ?? run.exitCode).toBeOneOf(["SIGINT", 130]);
    });
  }

  test("the CLI's own SIGINT handler runs", async () => {
    const run = await inTerminal({}, ["\x03"], { HANDLE_SIGINT: "1" });
    expect(run.output).toContain("HANDLER RAN");
    expect(run.exitCode).toBe(7);
  });

  test("the CLI's own SIGINT handler runs under Node", async () => {
    const run = await inTerminal({}, ["\x03"], { HANDLE_SIGINT: "1" }, [
      "node",
      await askForNode(),
    ]);
    expect(run.output).toContain("HANDLER RAN");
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
    const run = await throughPipe({}, "maybe\nn\n");
    expect(run.output).toContain(PRESS_Y_OR_N);
    expect(run.output).toContain("ANSWER=false");
  });

  test("stdin that ends with no answer gives the default, or fails with no default", async () => {
    expect((await throughPipe({ default: false }, "")).output).toContain("ANSWER=false");
    const none = await throughPipe({}, "");
    expect(none.output).toContain("stdin ended before a y or n answer");
    expect(none.exitCode).not.toBe(0);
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
    const stdoutWrite = spyOn(process.stdout, "write");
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

  test("raw mode is on before the prompt shows, so the terminal echoes no key typed after it", async () => {
    const { input, output, printed } = streams(true);
    const steps: string[] = [];
    Object.assign(input, { setRawMode: (mode: boolean) => steps.push(`raw ${mode}`) });
    output.on("data", () => steps.push("print"));
    const answer = confirm("Apply these changes?", { input, output });
    await untilPrinted(printed, "Apply these changes? (y/n) ");
    input.write("y");
    await answer;
    expect(steps.slice(0, 2)).toEqual(["raw true", "print"]);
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
