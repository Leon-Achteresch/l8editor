import { extractBenchmarkRevision } from "./lib/benchmark-revision.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as current from "../src/editor/project/lib/project-items.ts";

const baselineRef = process.argv.find(argument => argument.startsWith("--baseline-ref="))?.slice("--baseline-ref=".length);
async function loadBaseline(ref) {
  const directory = await mkdtemp(join(tmpdir(), "l8-project-rows-"));
  try {
    // Relative imports must come from the same revision as the algorithm under test.
    extractBenchmarkRevision(ref, directory, ["src/editor"]);
    return await import(pathToFileURL(join(directory, "src/editor/project/lib/project-items.ts")).href);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const source = baselineRef ? await loadBaseline(baselineRef) : current;
const items = Array.from({ length: 5_000 }, (_, index) => [
  { id: index * 2 + 1, name: `Folder ${index}`, type: "Folder", parent: null },
  { id: index * 2 + 2, name: `Item ${index}`, type: "Composition", parent: index * 2 + 1 },
]).flat();
const expanded = items.filter((item) => item.type === "Folder").map((item) => item.id);
const preparedAt = performance.now();
const index = source.indexProjectItems?.(items);
const open = new Set(expanded);
const indexMs = performance.now() - preparedAt;
const samples = Array.from({ length: 12 }, () => {
  const start = performance.now();
  const rows = index ? source.projectItemRows(index, open, "") : source.projectItemRows(items, expanded, "");
  const duration = performance.now() - start;
  if (rows.length !== items.length) throw new Error("Missing project rows");
  return duration;
});
console.log(JSON.stringify({ items: items.length, baselineRef: baselineRef ?? null, indexMs: index ? indexMs : null, samples,
  medianMs: [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)], maxMs: Math.max(...samples) }));
