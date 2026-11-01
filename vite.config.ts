import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import { z } from "zod";
import { pruneUnusedUiStyles } from "./scripts/lib/tailwind-sources.mjs";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  if (command === "build") {
    const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
    if (!z.url().safeParse(env.VITE_CONVEX_URL).success || !/^pk_(test|live)_[A-Za-z0-9+/=-]+$/.test(env.VITE_CLERK_PUBLISHABLE_KEY ?? "")) {
      throw new Error("Production builds require VITE_CONVEX_URL and VITE_CLERK_PUBLISHABLE_KEY.");
    }
  }
  return ({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    pruneUnusedUiStyles(fileURLToPath(new URL(".", import.meta.url))),
    tailwindcss(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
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
});
