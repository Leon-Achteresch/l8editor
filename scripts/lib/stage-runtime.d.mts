import type { Plugin } from "vite";

export function bundleStageRuntime(): Promise<{ code: string; files: string[] }>;
export function stageRuntime(): Plugin;
