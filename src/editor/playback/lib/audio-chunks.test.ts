import { expect, it } from "vitest";
import { audioChunks } from "./audio-chunks";
import type { AudioChunk } from "../types/preview-audio";

const RATES = [24_000 / 1001, 24, 25, 30_000 / 1001, 30, 50, 60_000 / 1001, 60, 12.345];

function take(chunks: Generator<AudioChunk>, count: number) {
  return Array.from({ length: count }, () => chunks.next().value).filter((chunk): chunk is AudioChunk => chunk !== undefined);
}

it.each(RATES.flatMap((fps) => [44_100, 48_000, 96_000].map((rate) => [fps, rate])))("joins ten minutes at %d fps and %d Hz on whole samples without adding up rounding", (fps, rate) => {
  const end = Math.round(fps * 600) - 1;
  const chunks = [...audioChunks({ loop: false, plan: { start: 0, first: 0, end, step: 1, fps } }, fps, rate)];
  let position = 0;
  for (const chunk of chunks) {
    expect(chunk.position).toBe(position);
    expect(chunk.media).toBe(position);
    expect(Number.isInteger(chunk.frames)).toBe(true);
    position += chunk.frames;
  }
  expect(Math.abs(position - (end + 1) * rate / fps)).toBeLessThanOrEqual(0.5);
});

it.each(RATES)("keeps thousands of loops at %d fps within half a sample of the picture", (fps) => {
  const plan = { start: 10, first: 11, end: 16, step: 3, fps };
  const chunks = take(audioChunks({ loop: true, plan }, fps, 44_100), 5_000);
  let position = 0;
  for (const [pass, chunk] of chunks.entries()) {
    const ticks = pass === 0 ? 0 : 2 + (pass - 1) * 3;
    expect(chunk.position).toBe(position);
    expect(Math.abs(chunk.position - ticks * 3 * 44_100 / fps)).toBeLessThanOrEqual(0.5);
    expect(chunk.media).toBe(Math.round((pass === 0 ? 11 : 10) * 44_100 / fps));
    position += chunk.frames;
  }
});
