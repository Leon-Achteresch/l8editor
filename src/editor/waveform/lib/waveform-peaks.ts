import { z } from "zod";
import type { WaveformClip, WaveformPeaks, WaveformSlice } from "../types/waveform";

export const WAVEFORM_RATE = 50;
export const WAVEFORM_SLICE_SECONDS = 60;
const FULL_SCALE = 127;

const sliceSchema = z.object({ from: z.number().nonnegative(), rate: z.number().positive(), duration: z.number().nonnegative(), peaks: z.array(z.number()) });

export const readWaveformSlice = (value: unknown): WaveformSlice => sliceSchema.parse(value);

export function nextWaveformSlice(last: WaveformSlice) {
  const end = last.from + last.peaks.length / 2 / last.rate;
  return last.peaks.length > 0 && end < last.duration - 1 / last.rate ? end : undefined;
}

export function joinWaveform(slices: WaveformSlice[]): WaveformPeaks {
  return { rate: slices[0]?.rate ?? WAVEFORM_RATE, peaks: slices.flatMap((slice) => slice.peaks) };
}

const joined = new WeakMap<WaveformSlice[], WaveformPeaks>();

export function sharedWaveform(slices: WaveformSlice[]) {
  const known = joined.get(slices);
  if (known) return known;
  const peaks = joinWaveform(slices);
  joined.set(slices, peaks);
  return peaks;
}

export function sourceSeconds(clip: WaveformClip, time: number) {
  return (time - clip.start) * 100 / clip.stretch;
}

export function hasWaveform(clip: WaveformClip) {
  return Boolean(clip.item && clip.soundSource && !clip.timeRemapped && clip.stretch > 0);
}

export function waveformColumns({ rate, peaks }: WaveformPeaks, clip: WaveformClip, from: number, to: number, columns: number): [number, number][] {
  const out: [number, number][] = [];
  const total = peaks.length / 2;
  const seconds = (to - from) / columns;
  for (let column = 0; column < columns; column++) {
    const start = sourceSeconds(clip, from + column * seconds) * rate;
    const end = sourceSeconds(clip, from + (column + 1) * seconds) * rate;
    let low = 0;
    let high = 0;
    for (let index = Math.max(0, Math.floor(start)); index < Math.min(total, Math.max(Math.floor(start) + 1, Math.ceil(end))); index++) {
      low = Math.min(low, peaks[index * 2]);
      high = Math.max(high, peaks[index * 2 + 1]);
    }
    out.push([low / FULL_SCALE, high / FULL_SCALE]);
  }
  return out;
}
