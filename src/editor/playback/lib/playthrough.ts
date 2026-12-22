import type { PlaythroughState } from "../types/playthrough";

const RENDER_RESERVE = 1.15;
const START_MARGIN_MS = 250;

export function msUntilPlaythrough({ order, ready, framesPerSecond, playedPerSecond }: PlaythroughState): number {
  let missing = 0;
  let wait = 0;
  for (const [position, frame] of order.entries()) {
    if (ready.has(frame)) continue;
    if (framesPerSecond <= 0) return Infinity;
    missing++;
    const finishedMs = missing * 1000 * RENDER_RESERVE / framesPerSecond + START_MARGIN_MS;
    wait = Math.max(wait, finishedMs - position * 1000 / playedPerSecond);
  }
  return wait;
}
