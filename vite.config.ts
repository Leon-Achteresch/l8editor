import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import { bundleBudget } from "./scripts/lib/bundle-budget.mjs";
import { pruneUnusedUiStyles } from "./scripts/lib/tailwind-sources.mjs";
const host = process.env.TAURI_DEV_HOST;
const START_MODULES = /\/src\/(main\.tsx|editor\/Editor\.tsx|lib\/motion-features\.ts|routes\/index\.tsx)/;
const SMALLEST_SHARED_PART = 20_000;
const RELEASE_NOTES = /\/release-notes\.json$/;
const WORKSPACE_MODULES = /\/src\/editor\/Editor(Panels|Dialogs)\.tsx$/;

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    pruneUnusedUiStyles(fileURLToPath(new URL(".", import.meta.url))),
    tailwindcss(),
    bundleBudget({ limits: { start: 1040, workspace: 800, chat: 270 }, modules: { workspace: "src/editor/EditorPanels.tsx", chat: "src/features/ai-chat/AiChatPanel.tsx" } }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },

  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "start", test: START_MODULES, priority: 2 },
            { name: "release-notes", test: RELEASE_NOTES, priority: 2 },
            { name: "shared", minShareCount: 2, entriesAware: true, entriesAwareMergeThreshold: SMALLEST_SHARED_PART, priority: 1 },
            { name: "workspace", test: WORKSPACE_MODULES, priority: 0 },
          ],
        },
      },
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
});
