import { expect, it } from "vitest";
import { hasWaveform, joinWaveform, nextWaveformSlice, sharedWaveform, waveformColumns } from "./lib/waveform-peaks";
import type { WaveformClip } from "./types/waveform";

const clip: WaveformClip = { item: 4, soundSource: 77, in: 1, out: 3, start: 1, stretch: 100 };
const peaks = { rate: 2, peaks: [-127, 127, 0, 0, -64, 32, 0, 0, -10, 10, 0, 0, 0, 0, 0, 0] };

it("shows the part of the source the clip plays", () => {
  expect(waveformColumns(peaks, clip, 1, 3, 4)).toEqual([[-1, 1], [0, 0], [-64 / 127, 32 / 127], [0, 0]]);
  expect(waveformColumns(peaks, { ...clip, start: 0 }, 1, 3, 2)).toEqual([[-64 / 127, 32 / 127], [-10 / 127, 10 / 127]]);
  expect(waveformColumns(peaks, { ...clip, stretch: 50 }, 1, 3, 2)).toEqual([[-1, 1], [-10 / 127, 10 / 127]]);
});

it("draws silence beyond the media", () => {
  expect(waveformColumns(peaks, clip, 90, 92, 2)).toEqual([[0, 0], [0, 0]]);
});

it("skips clips whose sound does not run evenly", () => {
  expect(hasWaveform(clip)).toBe(true);
  for (const change of [{ item: null }, { soundSource: null }, { timeRemapped: true }, { stretch: -100 }]) expect(hasWaveform({ ...clip, ...change })).toBe(false);
});

it("loads long media slice by slice until the end", () => {
  const slice = { from: 0, rate: 50, duration: 100, peaks: Array<number>(6000).fill(1) };
  expect(nextWaveformSlice(slice)).toBe(60);
  expect(nextWaveformSlice({ ...slice, from: 60, peaks: Array<number>(4000).fill(1) })).toBeUndefined();
  expect(nextWaveformSlice({ ...slice, peaks: [] })).toBeUndefined();
  const slices = [slice, slice];
  expect(joinWaveform(slices).peaks).toHaveLength(12000);
  expect(sharedWaveform(slices)).toBe(sharedWaveform(slices));
});
