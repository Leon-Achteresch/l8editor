// Freeze the benchmark's frontend modules so concurrent edits/HMR cannot reset a run.
import { build } from "vite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const directory = await mkdtemp(join(tmpdir(), "l8-preview-benchmark-"));
await build({
  configFile: false, root, base: "/",
  resolve: { alias: { "@": join(root, "src") } },
  build: { outDir: directory, emptyOutDir: true, rollupOptions: { input: join(root, "scripts/preview-benchmark.html") } },
});
const server = Bun.serve({
  hostname: "127.0.0.1", port: 1422,
  async fetch(request) {
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    const entry = pathname === "/" || pathname === "/index.html";
    const path = resolve(directory, `.${entry ? "/scripts/preview-benchmark.html" : pathname}`);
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
