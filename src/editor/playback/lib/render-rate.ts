import type { RenderRate } from "../types/playthrough";

const WINDOW_MS = 1500;
const MIN_FRAMES = 6;

export function createRenderRate(started: number): RenderRate {
  const samples: [time: number, frames: number][] = [];
  let total = 0;
  return {
    add(frames, now) {
      total += frames;
      samples.push([now, frames]);
      while (samples.length > 1 && samples[0][0] < now - WINDOW_MS) samples.shift();
    },
    perSecond(now) {
      if (total < MIN_FRAMES || now <= started) return 0;
      const overall = total * 1000 / (now - started);
      const from = Math.max(started, now - WINDOW_MS);
      const recent = samples.reduce((sum, [time, frames]) => time >= from ? sum + frames : sum, 0) * 1000 / (now - from);
      return Math.min(overall, recent);
    },
  };
}
