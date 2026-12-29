import type { Plugin } from "vite";

export function bundleBudget(options: { limits: Record<string, number>; modules: Record<string, string> }): Plugin;
