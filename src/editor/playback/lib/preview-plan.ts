import { z } from "zod";
import type { PreviewPlan, PreviewSettings } from "../types/preview";

const MAX_PREVIEW_FRAMES = 20_000;
export const PREVIEW_MAX_SIDE = 960;
export const PREVIEW_MEMORY_BYTES = 256 * 1024 * 1024;
const RGBA_BYTES_PER_PIXEL = 4;

export const previewSettingsSchema = z.object({
  loop: z.boolean(),
  moveTimeToPreviewTime: z.boolean().default(true),
  resolution: z.enum(["auto", "full", "half", "third", "quarter", "custom"]).default("auto"),
  customResolution: z.number().int().min(1).max(40).default(2),
  plan: z.object({
    start: z.number().int().nonnegative(), end: z.number().int().nonnegative(),
    first: z.number().int().nonnegative(), step: z.number().int().positive(),
    fps: z.number().positive(),
  }).refine((plan) => plan.start <= plan.first && plan.first <= plan.end, "Ungültiger Vorschaubereich"),
});

function frameCount(start: number, plan: PreviewPlan) {
  return Math.floor((plan.end - start) / plan.step) + 1;
}

export function previewFrameAt(settings: PreviewSettings, elapsedMs: number): number | null {
  const { plan, loop } = settings;
  const tick = Math.floor(Math.max(0, elapsedMs) * plan.fps / (1000 * plan.step));
  const initialCount = frameCount(plan.first, plan);
  if (tick < initialCount) return plan.first + tick * plan.step;
  if (!loop) return null;
  return plan.start + ((tick - initialCount) % frameCount(plan.start, plan)) * plan.step;
}

export function previewFrames(settings: PreviewSettings): number[] {
  const { plan, loop } = settings;
  const initialCount = frameCount(plan.first, plan);
  const count = loop ? frameCount(plan.start, plan) + ((plan.first - plan.start) % plan.step === 0 ? 0 : initialCount) : initialCount;
  if (count > MAX_PREVIEW_FRAMES) throw new Error("Vorschaubereich zu lang. Bitte den Arbeitsbereich verkürzen.");
  const frames = new Set<number>();
  for (let frame = plan.first; frame <= plan.end; frame += plan.step) frames.add(frame);
  if (loop) for (let frame = plan.start; frame <= plan.end; frame += plan.step) frames.add(frame);
  return [...frames].sort((a, b) => a - b);
}

export function previewSize(width: number, height: number, count: number, settings: PreviewSettings) {
  const factors = { auto: 1, full: 1, half: 2, third: 3, quarter: 4, custom: settings.customResolution };
  const scale = Math.min(1 / factors[settings.resolution], PREVIEW_MAX_SIDE / Math.max(width, height),
    Math.sqrt(PREVIEW_MEMORY_BYTES / (count * width * height * RGBA_BYTES_PER_PIXEL)));
  const longest = Math.max(width, height);
  let side = Math.max(1, Math.floor(longest * scale));
  const dimensions = () => ({ width: Math.max(1, Math.round(width * side / longest)), height: Math.max(1, Math.round(height * side / longest)) });
  let size = dimensions();
  // Match the native renderer's rounded dimensions, including very narrow comps.
  while (side > 1 && size.width * size.height * count * RGBA_BYTES_PER_PIXEL > PREVIEW_MEMORY_BYTES) {
    side--;
    size = dimensions();
  }
  return size;
}
