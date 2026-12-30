import { fileURLToPath } from "node:url";
import { build } from "vite";

const RUNTIME_LINES = 100_000;
const VIRTUAL_ID = "virtual:stage-runtime";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const root = fileURLToPath(new URL("../..", import.meta.url));
const runtimeDir = fileURLToPath(new URL("../../src/features/studio/stage/runtime/", import.meta.url));

const slashes = (path) => path.replaceAll("\\", "/");

export async function bundleStageRuntime() {
  const [result] = [await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: "error",
    mode: "production",
    define: { "process.env.NODE_ENV": '"production"' },
    build: {
      write: false,
      minify: true,
      target: "es2022",
      reportCompressedSize: false,
      lib: { entry: `${runtimeDir}main.ts`, formats: ["iife"], name: "l8Stage" },
    },
  })].flat();
  const chunk = result.output.find((item) => item.type === "chunk");
  return { code: "\n".repeat(RUNTIME_LINES) + chunk.code, files: Object.keys(chunk.modules).filter((id) => slashes(id).startsWith(slashes(runtimeDir))) };
}

export function stageRuntime() {
  let bundled = null;
  return {
    name: "l8editor-stage-runtime",
    resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : null),
    async load(id) {
      if (id !== RESOLVED_ID) return null;
      bundled ??= bundleStageRuntime();
      const { code, files } = await bundled.catch((error) => {
        bundled = null;
        throw error;
      });
      files.forEach((file) => this.addWatchFile(file));
      return { code: `export default ${JSON.stringify(code)};`, map: null };
    },
    watchChange(id) {
      if (slashes(id).startsWith(slashes(runtimeDir))) bundled = null;
    },
    handleHotUpdate({ file, server }) {
      if (!slashes(file).startsWith(slashes(runtimeDir))) return undefined;
      bundled = null;
      const module = server.moduleGraph.getModuleById(RESOLVED_ID);
      return module ? [module] : undefined;
    },
  };
}
