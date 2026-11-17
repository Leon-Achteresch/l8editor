import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import type { PeakPath, PeakSettings, PeakTarget } from "../types/peak-pattern";

const MAX_SECONDS = 86_400;
const MAX_VALUE = 1_000_000;
export const peakUnits = {
  "transform/position": "px",
  "transform/scale": "Prozentpunkte",
  "transform/rotation": "Grad",
  "transform/opacity": "Prozentpunkte",
} as const;
export const peakPathSchema = z.enum(["transform/position", "transform/scale", "transform/rotation", "transform/opacity"]);

const id = z.number().int().nonnegative();
const values = z.array(z.number().min(-MAX_VALUE).max(MAX_VALUE)).min(1).max(3);
export const peakSettingsSchema = z.object({
  startSeconds: z.number().min(0).max(MAX_SECONDS),
  durationSeconds: z.number().positive().max(MAX_SECONDS),
  peakFraction: z.number().gt(0).lt(1),
  delta: values,
}).strict().refine(({ startSeconds, durationSeconds }) => startSeconds + durationSeconds <= MAX_SECONDS);
export const peakTargetSchema = z.object({ comp: id, layer: id, prop: id }).strict();

const jsonToken = (limit: number) => z.string().min(1).max(limit).refine((token) => {
  try {
    JSON.parse(token);
    return true;
  } catch {
    return false;
  }
});

const peakRowSchema = z.object({
  compSeconds: z.number().min(0).max(MAX_SECONDS),
  layerSeconds: z.number().min(-MAX_SECONDS).max(MAX_SECONDS),
  layerTick: z.string().refine((tick) => /^-?\d{1,18}$/u.test(tick), { abort: true }),
  value: values,
}).strict();

export const peakPlanSchema = z.object({
  target: peakTargetSchema,
  settings: peakSettingsSchema,
  revision: id,
  sourceJson: jsonToken(512_000),
  path: peakPathSchema,
  name: z.string(),
  unit: z.enum(["px", "Grad", "Prozentpunkte"]),
  base: values,
  rows: z.tuple([peakRowSchema, peakRowSchema, peakRowSchema]),
  keysJson: jsonToken(64_000),
  changed: z.boolean(),
}).strict().refine(({ rows: [start, peak, end], base, settings, path, unit, changed }) => (
  unit === peakUnits[path]
  && start.compSeconds < peak.compSeconds && peak.compSeconds < end.compSeconds
  && BigInt(start.layerTick) < BigInt(peak.layerTick) && BigInt(peak.layerTick) < BigInt(end.layerTick)
  && base.length === settings.delta.length
  && [start, peak, end].every((row) => row.value.length === base.length)
  && base.every((value, i) => start.value[i] === value && end.value[i] === value && peak.value[i] === value + (settings.delta[i] ?? 0))
  && (!changed || base.some((value, i) => value !== peak.value[i]))
), "Widersprüchlicher Pulsplan.");

export function peakSettings(start: string, duration: string, fraction: string, delta: string): PeakSettings | null {
  if ([start, duration, fraction, delta].some((part) => !part.trim())) return null;
  try {
    const raw: unknown = JSON.parse(delta);
    const result = peakSettingsSchema.safeParse({
      startSeconds: Number(start),
      durationSeconds: Number(duration),
      peakFraction: Number(fraction) / 100,
      delta: Array.isArray(raw) ? raw : [raw],
    });
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function readPeakPlan(target: PeakTarget, settings: PeakSettings, path: PeakPath) {
  const result = peakPlanSchema.safeParse(await engineCall("anim.peakPlan", { target, settings }));
  if (!result.success) throw new Error("Die Engine hat einen ungültigen Pulsplan geliefert.");
  const plan = result.data;
  if (plan.path !== path || JSON.stringify(plan.target) !== JSON.stringify(target) || JSON.stringify(plan.settings) !== JSON.stringify(settings)) {
    throw new Error("Der Pulsplan gehört zu anderen Einstellungen oder einer anderen Eigenschaft.");
  }
  return plan;
}

export function peakDelta(value: unknown, path: PeakPath) {
  const amount = path === "transform/opacity" ? -20 : 20;
  return Array.isArray(value) ? JSON.stringify(value.map((_, index) => index === 0 ? amount : 0)) : String(amount);
}
