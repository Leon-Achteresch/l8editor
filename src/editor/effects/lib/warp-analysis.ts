import { z } from "zod";
import type { PropertyGroup, PropertyNode } from "../../inspector/types/properties";
import type { WarpProgress, WarpStatus } from "../types/warp-analysis";

const WARP_PARAMS = ["stabilization/smoothness", "advanced/detailedAnalysis"];
const ANALYZING_STEP = 1;
const INTERNAL_PARAMS = ["/analysis", "/analysisKey"];

const progressSchema = z.object({
  step: z.number(),
  done: z.number().nonnegative(),
  total: z.number().nonnegative(),
  cancelled: z.boolean(),
  error: z.string().nullable().optional(),
});

const statusSchema = z.object({
  running: z.boolean(),
  progress: progressSchema.nullable(),
  outcome: progressSchema.nullable().optional(),
  analyzed: z.boolean().optional(),
  frames: z.number().int().nonnegative().optional(),
});

function paths(node: PropertyNode): string[] {
  return "children" in node ? node.children.flatMap(paths) : [node.path];
}

export function isWarpStabilizer(group: PropertyGroup) {
  const own = paths(group);
  return WARP_PARAMS.every((param) => own.some((path) => path.endsWith(`/${param}`)));
}

export function withoutWarpInternals(group: PropertyGroup): PropertyGroup {
  return { ...group, children: group.children.filter((node) => !INTERNAL_PARAMS.some((suffix) => node.path.endsWith(suffix))) };
}

export function parseWarpStatus(value: unknown): WarpStatus {
  const status = statusSchema.parse(value);
  return { running: status.running, progress: status.progress, outcome: status.outcome ?? null, analyzed: status.analyzed ?? false, frames: status.frames ?? null };
}

export function warpPercent(progress: WarpProgress | null) {
  if (!progress?.total) return 0;
  return Math.min(100, Math.round((progress.done / progress.total) * 100));
}

export function warpStepLabel(progress: WarpProgress | null) {
  return progress && progress.step > ANALYZING_STEP ? "Stabilisieren" : "Analysieren";
}
