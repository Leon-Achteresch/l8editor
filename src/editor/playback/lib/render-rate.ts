import type { RenderRate } from "../types/playthrough";

const WINDOW_MS = 1500;
const MIN_FRAMES = 6;
const HALF_DONE = 0.5;

export function createRenderRate(): RenderRate {
  const samples: [time: number, frames: number][] = [];
  let workers = 1;
  let started = Infinity;
  let total = 0;
  let warm: { at: number; frames: number } | null = null;
  const since = (from: number, frames: number, now: number) => frames * 1000 / Math.max(1, now - from);
  return {
    begin(count, now) {
      workers = count;
      started = now;
    },
    add(frames, now) {
      total += frames;
      samples.push([now, frames]);
      while (samples.length > 1 && samples[0][0] < now - WINDOW_MS) samples.shift();
      if (!warm && total >= workers) warm = { at: now, frames: total };
    },
    perSecond(now) {
      if (total < MIN_FRAMES || now <= started) return 0;
      if (!warm || total - warm.frames < workers) return since(started, total, now);
      const from = Math.max(warm.at, now - WINDOW_MS);
      const recent = samples.reduce((sum, [time, frames]) => time > from ? sum + frames : sum, 0);
      return Math.min(since(started, total + workers * HALF_DONE, now), since(warm.at, total - warm.frames, now), since(from, recent, now));
    },
  };
}
