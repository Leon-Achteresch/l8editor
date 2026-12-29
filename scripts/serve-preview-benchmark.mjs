// Freeze the benchmark's frontend modules so concurrent edits/HMR cannot reset a run.
import { build } from "vite";
import { createRequire } from "node:module";
import { cp, mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import tailwindcss from "@tailwindcss/vite";
import { extractBenchmarkRevision } from "./lib/benchmark-revision.mjs";
import { pruneUnusedUiStyles } from "./lib/tailwind-sources.mjs";

const workspace = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scratch = await mkdtemp(join(tmpdir(), "l8-preview-benchmark-"));
const directory = join(scratch, "dist");
const entry = process.argv.includes("--scrub") ? "scrub-benchmark.html" : "editor-benchmark.html";
const probes = new Map([
  ...process.argv.includes("--scrub") ? [
    ["src/editor/playback/hooks/use-scrub-preview.ts", {
      source: "framePresenter(canvas, image.width, image.height).show(0, image.data);",
      replacement: 'framePresenter(canvas, image.width, image.height).show(0, image.data); window.dispatchEvent(new CustomEvent("scrub-benchmark-present", { detail: { time: target, canvas } }));' }],
    ["src/editor/playback/lib/scrub-frame.ts", {
      source: 'return parsePixelPacket(await invoke<unknown>("l8engine_scrub_frame", { comp, time }));',
      replacement: 'window.dispatchEvent(new CustomEvent("scrub-benchmark-request", { detail: { time } })); return parsePixelPacket(await invoke<unknown>("l8engine_scrub_frame", { comp, time }));' }],
  ] : [],
  ...process.argv.includes("--profile") ? [
    ["src/editor/lib/editor-update.ts", {
      source: 'const state = editorStateSchema.parse(await invoke<unknown>("l8engine_editor_update", { params, onFrame }));',
      replacement: 'const started = performance.now(); const response = await invoke<unknown>("l8engine_editor_update", { params, onFrame }); window.dispatchEvent(new CustomEvent("editor-benchmark-ipc", { detail: { command: "l8.editorUpdate", ms: performance.now() - started } })); const state = editorStateSchema.parse(response);' }],
    ["src/editor/lib/engine.ts", {
      source: 'return invoke<unknown>("l8engine_call", { command, params });',
      replacement: 'const started = performance.now(); try { return await invoke<unknown>("l8engine_call", { command, params }); } finally { window.dispatchEvent(new CustomEvent("editor-benchmark-ipc", { detail: { command, ms: performance.now() - started } })); }' }],
  ] : [],
]);
// Rebuild the same UI harness against the specified pre-optimization sources
// without changing the working tree or other in-progress user edits.
const baselineRef = process.argv.find((argument) => argument.startsWith("--baseline-ref="))?.slice("--baseline-ref=".length);
const root = baselineRef ? join(scratch, "source") : workspace;
try {
  if (baselineRef) {
    await mkdir(root);
    extractBenchmarkRevision(baselineRef, root);
    await cp(join(workspace, "scripts"), join(root, "scripts"), { recursive: true });
    execFileSync("bun", ["install", "--frozen-lockfile", "--ignore-scripts"], { cwd: root, stdio: "inherit" });
  }
  const baselinePrunesUi = !baselineRef || (await readFile(join(root, "vite.config.ts"), "utf8")).includes("pruneUnusedUiStyles");
  const historicalEditor = (await readdir(join(root, "src/editor"))).includes("editor.tsx");
  await build({
    configFile: false, root, base: "/",
    define: { __L8_BENCHMARK_BASELINE__: JSON.stringify(baselineRef ?? null) },
    plugins: [
      ...(baselinePrunesUi ? [pruneUnusedUiStyles(root)] : []),
      { name: "editor-benchmark-probes", enforce: "pre",
        transform(code, id) {
          const probe = probes.get(relative(root, id.split("?")[0]).split(sep).join("/"));
          if (!probe?.source || !code.includes(probe.source)) return;
          probe.applied = true;
          return code.replace(probe.source, () => probe.replacement);
        },
        buildEnd(error) {
          const missing = [...probes].filter(([, probe]) => !probe.applied).map(([file]) => file);
          if (!error && missing.length > 0) throw new Error(`Messpunkt passt nicht mehr zum Quelltext: ${missing.join(", ")}`);
        } },
      tailwindcss(),
    ],
    resolve: { alias: { "@": join(root, "src"), ...(historicalEditor ? { "../src/editor/Editor": join(root, "src/editor/editor.tsx") } : {}), ...(process.argv.includes("--profile")
      ? { "react-dom/client": createRequire(join(root, "package.json")).resolve("react-dom/profiling") } : {}) } },
    build: { outDir: directory, emptyOutDir: true, rollupOptions: { input: join(root, `scripts/${entry}`) } },
  });
} catch (error) {
  await rm(scratch, { recursive: true, force: true });
  throw error;
}
const server = Bun.serve({
  hostname: "127.0.0.1", port: 1422,
  async fetch(request) {
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    const isEntry = pathname === "/" || pathname === "/index.html";
    const path = resolve(directory, `.${isEntry ? `/scripts/${entry}` : pathname}`);
    if (!path.startsWith(directory + sep)) return new Response(null, { status: 404 });
    const file = Bun.file(path);
    return await file.exists() ? new Response(file) : new Response(null, { status: 404 });
  },
});
console.log(`PREVIEW_BENCHMARK_URL=${server.url}`);
async function close() {
  server.stop(true);
  await rm(scratch, { recursive: true, force: true });
  process.exit(0);
}
process.on("SIGINT", close);
process.on("SIGTERM", close);
