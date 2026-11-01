import { execFileSync } from "node:child_process";
import { projectItemRows as currentRows } from "../src/editor/project/lib/project-items.ts";

const baselineRef = process.argv.find((argument) => argument.startsWith("--baseline-ref="))?.slice("--baseline-ref=".length);
let projectItemRows = currentRows;
if (baselineRef) {
  const source = execFileSync("git", ["show", `${baselineRef}:src/editor/project/lib/project-items.ts`], { encoding: "utf8" });
  const compiled = new Bun.Transpiler({ loader: "ts" }).transformSync(source);
  ({ projectItemRows } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`));
}
const items = Array.from({ length: 5_000 }, (_, index) => [
  { id: index * 2 + 1, name: `Folder ${index}`, type: "Folder", parent: null },
  { id: index * 2 + 2, name: `Item ${index}`, type: "Composition", parent: index * 2 + 1 },
]).flat();
const expanded = items.filter((item) => item.type === "Folder").map((item) => item.id);
const samples = Array.from({ length: 12 }, () => {
  const start = performance.now();
  const rows = projectItemRows(items, expanded, "");
  const duration = performance.now() - start;
  if (rows.length !== items.length) throw new Error("Missing project rows");
  return duration;
});
console.log(JSON.stringify({ items: items.length, baselineRef: baselineRef ?? null, samples,
  medianMs: [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)], maxMs: Math.max(...samples) }));
