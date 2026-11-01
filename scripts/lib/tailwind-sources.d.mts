import type { Plugin } from "vite";

export function unusedUiSources(root: string): { unused: string[]; files: string[] };
export function pruneUnusedUiStyles(root: string): Plugin;
