// Freeze the benchmark's frontend modules so concurrent edits/HMR cannot reset a run.
import { build } from "vite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import tailwindcss from "@tailwindcss/vite";
import { pruneUnusedUiStyles } from "./lib/tailwind-sources.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const directory = await mkdtemp(join(tmpdir(), "l8-preview-benchmark-"));
const editorUi = process.argv.includes("--editor") || process.argv.includes("--scrub");
const entry = process.argv.includes("--scrub") ? "scrub-benchmark.html" : process.argv.includes("--fps") ? "playback-fps-benchmark.html"
  : process.argv.includes("--editor") ? "editor-benchmark.html" : "preview-benchmark.html";
// Rebuild the same UI harness against the specified pre-optimization sources
// without changing the working tree or other in-progress user edits.
const baselineRef = process.argv.find((argument) => argument.startsWith("--baseline-ref="))?.slice("--baseline-ref=".length);
const baselinePrunesUi = !baselineRef || execFileSync("git", ["show", `${baselineRef}:vite.config.ts`], { cwd: root, encoding: "utf8" }).includes("pruneUnusedUiStyles");
const baselinePaths = new Set(baselineRef ? execFileSync("git", ["ls-tree", "-r", "--name-only", baselineRef, "--", "src"], { cwd: root, encoding: "utf8" }).trim().split("\n") : []);
const baselineFiles = new Map(baselineRef ? ["src/editor/hooks/use-editor.ts", "src/editor/hooks/use-property-draft.ts",
  "src/editor/property-group.tsx", "src/editor/project/lib/project-items.ts", "src/editor/lib/editor-command-actions.ts",
  "src/features/shell/workspace-search.tsx", "src/components/interaction/StudioSelect.tsx",
  "src/editor/hooks/use-project-menu.ts", "src/editor/hooks/use-editor-shortcuts.ts", "src/providers/app-providers.tsx",
  "src/components/interaction/IconButton.tsx", "src/components/ui/tooltip.tsx", "src/components/interaction/MotionDisclosure.tsx",
  "src/editor/viewer/CompositionCanvas.tsx", "src/editor/composition-viewer.tsx", "src/editor/viewer/viewer.css",
  "src/editor/editor.css", "src/editor/effectcraft.css", "src/editor/lib/editor-state.ts"].filter((path) => baselinePaths.has(path)).map((path) => [
  join(root, path), execFileSync("git", ["show", `${baselineRef}:${path}`], { cwd: root, encoding: "utf8" }),
]) : []);
await build({
  configFile: false, root, base: "/",
  define: { __L8_BENCHMARK_BASELINE__: JSON.stringify(baselineRef ?? null) },
  plugins: [
    { name: "editor-benchmark-baseline", enforce: "pre", load: (id) => baselineFiles.get(id) },
    ...(baselinePrunesUi && editorUi ? [pruneUnusedUiStyles(root)] : []),
    { name: "editor-benchmark-profile", enforce: "pre", transform(code, id) {
      if (process.argv.includes("--scrub")) {
        if (id === join(root, "src/editor/hooks/use-editor.ts")) return code.replace('    if (locked.current) return false;', '    window.dispatchEvent(new CustomEvent("scrub-benchmark-command", { detail: { command, params } })); if (locked.current) return false;');
        if (id === join(root, "src/editor/hooks/use-scrub-preview.ts")) return code.replace('context.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);',
          'window.dispatchEvent(new CustomEvent("scrub-benchmark-present", { detail: { time: target } })); context.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);');
        if (id === join(root, "src/editor/lib/scrub-frame.ts")) return code.replace(
          'const packet = await invoke<unknown>("l8engine_scrub_frame", { comp, time });',
          'window.dispatchEvent(new CustomEvent("scrub-benchmark-request", { detail: { time } })); const packet = await invoke<unknown>("l8engine_scrub_frame", { comp, time });');
      }
      if (!process.argv.includes("--profile")) return;
      if (id === join(root, "src/editor/lib/editor-update.ts")) return code.replace(
        'const state = editorStateSchema.parse(await invoke<unknown>("l8engine_editor_update", { params, onFrame }));',
        'const started = performance.now(); const response = await invoke<unknown>("l8engine_editor_update", { params, onFrame }); window.dispatchEvent(new CustomEvent("editor-benchmark-ipc", { detail: { command: "l8.editorUpdate", ms: performance.now() - started } })); const state = editorStateSchema.parse(response);');
      if (id !== join(root, "src/editor/lib/engine.ts")) return;
      return code.replace('return invoke<unknown>("l8engine_call", { command, params });',
        'const started = performance.now(); try { return await invoke<unknown>("l8engine_call", { command, params }); } finally { window.dispatchEvent(new CustomEvent("editor-benchmark-ipc", { detail: { command, ms: performance.now() - started } })); }');
    } },
    ...(editorUi ? [tailwindcss()] : []),
  ],
  resolve: { alias: { "@": join(root, "src"), ...(process.argv.includes("--profile")
    ? { "react-dom/client": fileURLToPath(import.meta.resolve("react-dom/profiling")) } : {}) } },
  build: { outDir: directory, emptyOutDir: true, rollupOptions: { input: join(root, `scripts/${entry}`) } },
});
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
  await rm(directory, { recursive: true, force: true });
  process.exit(0);
}
process.on("SIGINT", close);
process.on("SIGTERM", close);
