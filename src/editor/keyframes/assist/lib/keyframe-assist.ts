import { z } from "zod";
import { loadEffectLabels } from "../../../inspector/lib/effect-labels";
import { propertyTexts } from "../../../inspector/lib/property-texts";
import { engineCall } from "../../../lib/engine";
import type { AssistPoint, KeyframeAssistMode } from "../types/keyframe-assist";

const MAX_VALUE = 1_000_000;
const MAX_FREQUENCY = 100;

export const KEYFRAME_ASSIST = {
  smooth: { command: "keys.smooth", title: "Keyframes glätten", minKeys: 3 },
  wiggle: { command: "keys.wiggle", title: "Keyframes streuen", minKeys: 2 },
} as const;

export function keyframeAssistMode(command: string): KeyframeAssistMode | null {
  if (command === KEYFRAME_ASSIST.smooth.command) return "smooth";
  if (command === KEYFRAME_ASSIST.wiggle.command) return "wiggle";
  return null;
}

const pointSchema = z.object({ time: z.number().finite(), value: z.array(z.number().finite()).min(1).max(4) }).strict();
export const assistPropertySchema = z.object({
  layer: z.number().int().nonnegative(),
  prop: z.number().int().nonnegative(),
  layerName: z.string(),
  name: z.string(),
  path: z.string(),
  keysBefore: z.number().int().nonnegative(),
  keysAfter: z.number().int().nonnegative(),
  before: z.array(pointSchema),
  after: z.array(pointSchema),
}).strict().transform((property) => ({ ...property, name: propertyTexts()?.propertyLabel(property.path, property.name) ?? property.name }));
export const assistPreviewSchema = z.object({ properties: z.array(assistPropertySchema) }).strict();

const number = (text: string) => (text.trim() ? Number(text) : Number.NaN);

export function assistParams(mode: KeyframeAssistMode, first: string, second: string): Record<string, unknown> | null {
  const a = number(first);
  if (mode === "smooth") return a >= 0 && a <= MAX_VALUE ? { tolerance: a } : null;
  const b = number(second);
  if (!(a > 0 && a <= MAX_FREQUENCY) || !(b >= 0 && b <= MAX_VALUE)) return null;
  return { apply: "temporal", frequency: a, magnitude: b };
}

export async function readAssistPreview(mode: KeyframeAssistMode, params: Record<string, unknown>) {
  const [preview] = await Promise.all([engineCall(KEYFRAME_ASSIST[mode].command, { ...params, preview: true }), loadEffectLabels()]);
  const result = assistPreviewSchema.safeParse(preview);
  if (!result.success) throw new Error("Die Engine hat eine ungültige Vorschau geliefert.");
  return result.data;
}

export function curvePaths(before: AssistPoint[], after: AssistPoint[], width: number, height: number) {
  const all = [...before, ...after];
  if (all.length === 0) return { before: [], after: [] };
  const times = all.map((point) => point.time);
  const values = all.flatMap((point) => point.value);
  const [t0, t1] = [Math.min(...times), Math.max(...times)];
  const [v0, v1] = [Math.min(...values), Math.max(...values)];
  const x = (time: number) => (t1 > t0 ? ((time - t0) / (t1 - t0)) * width : width / 2);
  const y = (value: number) => (v1 > v0 ? height - ((value - v0) / (v1 - v0)) * height : height / 2);
  const dims = Math.max(...all.map((point) => point.value.length));
  const path = (points: AssistPoint[]) => Array.from({ length: dims }, (_, dim) => points
    .filter((point) => point.value[dim] !== undefined)
    .map((point, index) => `${index === 0 ? "M" : "L"}${x(point.time).toFixed(1)},${y(point.value[dim] ?? 0).toFixed(1)}`)
    .join(" "));
  return { before: path(before), after: path(after) };
}
