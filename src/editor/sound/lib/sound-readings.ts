import { z } from "zod";
import type { Beats, LoudnessPlan, LoudnessReading, Pauses } from "../types/sound";

export const LOUDNESS_PEAK_LIMIT = -1;

const loudnessSchema = z.object({ integrated: z.number().nullable(), peak: z.number() });
const pausesSchema = z.object({ pauses: z.array(z.object({ start: z.number(), end: z.number() })), seconds: z.number() });
const beatsSchema = z.object({ bpm: z.number().positive(), beats: z.array(z.number()) });

export const readLoudness = (value: unknown): LoudnessReading => loudnessSchema.parse(value);
export const readPauses = (value: unknown): Pauses => pausesSchema.parse(value);
export const readBeats = (value: unknown): Beats => beatsSchema.parse(value);

export function loudnessPlan({ integrated, peak }: LoudnessReading, target: number): LoudnessPlan | null {
  if (integrated === null) return null;
  const wanted = target - integrated;
  const gain = Math.min(wanted, LOUDNESS_PEAK_LIMIT - peak);
  return { gain, after: integrated + gain, limited: wanted - gain > 0.05 };
}

const decibel = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
const decimal = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const formatGain = (value: number) => `${decibel.format(value)} dB`;
export const formatLoudness = (value: number) => `${decimal.format(value)} LUFS`;
export const formatSeconds = (value: number) => `${decimal.format(value)} s`;
