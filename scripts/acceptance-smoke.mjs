import { readFile } from "node:fs/promises";
import { acceptanceSmoke } from "./lib/acceptance-smoke.mjs";

const [binary, expected] = process.argv.slice(2);
if (!binary) {
  console.error("Aufruf: bun scripts/acceptance-smoke.mjs <Pfad zur Binärdatei> [Version]");
  process.exit(2);
}
const version = expected ?? JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")).version;
const outcomes = await acceptanceSmoke(binary, version);
for (const outcome of outcomes) console.log(outcome.passed ? `ok   ${outcome.passed}` : `FEHL ${outcome.problem}`);
if (outcomes.some((outcome) => outcome.problem)) process.exit(1);
