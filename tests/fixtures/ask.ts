// Asks one question with the options given as JSON in argv[2] and prints the answer, for the prompt tests.
import { type ConfirmOptions, confirm } from "../../src/index.js";

const options: ConfirmOptions = JSON.parse(process.argv[2] ?? "{}");
if (process.env.HANDLE_SIGINT) {
  process.on("SIGINT", () => {
    console.log("HANDLER RAN");
    process.exit(7);
  });
}
const answer = await confirm("Apply these changes?", options);
console.log(`ANSWER=${answer}`);
