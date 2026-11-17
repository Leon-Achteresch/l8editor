import { z } from "zod";
import { clipFadesSchema, engineCall } from "../../../lib/engine";
import type { AudioFadeTarget } from "../types/audio-fades";

export const MAX_FADE_SECONDS = 60;
const id = z.number().int().positive();
const revision = z.number().int().nonnegative();
const target = z.object({ comp: id, layer: id }).strict();
export const fadeStateSchema = z.object({
  target, fades: clipFadesSchema, revision, projectEpoch: revision, locked: z.boolean(),
  duration: z.number().positive(), effectiveIn: z.number().nonnegative(), effectiveOut: z.number().nonnegative(),
}).strict().refine((state) => state.effectiveIn + state.effectiveOut <= state.duration + 1e-9);

export async function readFadeState(target: AudioFadeTarget) {
  const result = fadeStateSchema.safeParse(await engineCall("audio.fadeState", { target }));
  if (!result.success || result.data.target.comp !== target.comp || result.data.target.layer !== target.layer) {
    throw new Error("Ungültige Fade-Daten für diesen Clip.");
  }
  return result.data;
}

export function fadeDuration(value: string) {
  if (!/^\d+(?:\.\d{1,3})?$/u.test(value)) return null;
  const seconds = Number(value);
  return seconds <= MAX_FADE_SECONDS ? Math.round(seconds * 1000) : null;
}

const secondsFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });

export function formatFadeSeconds(value: number) {
  return `${secondsFormat.format(value)} s`;
}
