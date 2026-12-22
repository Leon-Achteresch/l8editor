import { z } from "zod";
import type { PreviewPlan, PreviewSettings } from "../types/preview";
import { PREVIEW_MAX_PIXELS, PREVIEW_MAX_SIDE } from "./preview-limits";
export { PREVIEW_MAX_SIDE } from "./preview-limits";

const MAX_PREVIEW_FRAMES = 20_000;
const SAME_RATE = 0.01;

export const previewSettingsSchema = z.object({
  loop: z.boolean(),
  includeAudio: z.boolean().default(true),
  moveTimeToPreviewTime: z.boolean().default(true),
  resolution: z.enum(["auto", "full", "half", "third", "quarter", "custom"]).default("auto"),
  customResolution: z.number().int().min(1).max(40).default(2),
  plan: z.object({
    start: z.number().int().nonnegative(), end: z.number().int().nonnegative(),
    first: z.number().int().nonnegative(), step: z.number().int().positive(),
    fps: z.number().positive(),
  }).refine((plan) => plan.start <= plan.first && plan.first <= plan.end, "Ungültiger Vorschaubereich"),
});

export function playedRate({ fps }: Pick<PreviewPlan, "fps">, frameRate: number): number {
  return Math.abs(fps - frameRate) > SAME_RATE ? fps : frameRate;
}

function frameCount(start: number, plan: PreviewPlan) {
  return Math.floor((plan.end - start) / plan.step) + 1;
}

export function previewFrameAtTick({ plan, loop }: Pick<PreviewSettings, "loop" | "plan">, tick: number): number | null {
  const initialCount = frameCount(plan.first, plan);
  if (tick < initialCount) return plan.first + tick * plan.step;
  if (!loop) return null;
  return plan.start + ((tick - initialCount) % frameCount(plan.start, plan)) * plan.step;
}

export function previewFrames(settings: Pick<PreviewSettings, "loop" | "plan">): number[] {
  const { plan, loop } = settings;
  const first = loop ? plan.start : plan.first;
  const hasSecondGrid = loop && (plan.first - first) % plan.step !== 0;
  const count = frameCount(first, plan) + (hasSecondGrid ? frameCount(plan.first, plan) : 0);
  if (count > MAX_PREVIEW_FRAMES) throw new Error("Vorschaubereich zu lang. Bitte den Arbeitsbereich verkürzen.");

  // Aligned starts already belong to the loop grid. Otherwise merge the two ordered grids.
  const frames: number[] = [];
  let next = first;
  let second = hasSecondGrid ? plan.first : Infinity;
  for (let index = 0; index < count; index++) {
    if (next < second) {
      frames.push(next);
      next += plan.step;
    } else {
      frames.push(second);
      second += plan.step;
    }
  }
  return frames;
}

export function previewSize(width: number, height: number, settings: PreviewSettings) {
  const factors = { auto: 1, full: 1, half: 2, third: 3, quarter: 4, custom: settings.customResolution };
  const scale = Math.min(1 / factors[settings.resolution], PREVIEW_MAX_SIDE / Math.max(width, height),
    Math.sqrt(PREVIEW_MAX_PIXELS / (width * height)));
  const longest = Math.max(width, height);
  let side = Math.max(1, Math.floor(longest * scale));
  const dimensions = () => ({ width: Math.max(1, Math.round(width * side / longest)), height: Math.max(1, Math.round(height * side / longest)) });
  let size = dimensions();
  // Match native rounding without reducing resolution for a longer range.
  while (side > 1 && size.width * size.height > PREVIEW_MAX_PIXELS) {
    side--;
    size = dimensions();
  }
  return size;
}
