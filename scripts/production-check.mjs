import { readFile } from "node:fs/promises";
import { productionCspProblems } from "./lib/production-csp.mjs";

const config = JSON.parse(await readFile(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const problems = productionCspProblems(config);
if (problems.length > 0) {
  console.error(`Produktionsprüfung fehlgeschlagen:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
  process.exit(1);
}
