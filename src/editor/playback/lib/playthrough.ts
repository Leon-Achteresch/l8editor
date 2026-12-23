import type { PlaythroughState } from "../types/playthrough";

const RENDER_RESERVE = 1.13;
const RESERVE_FOR_ONE_WORKER = 0.3;
const START_MARGIN_MS = 250;

export function msUntilPlaythrough({ order, ready, framesPerSecond, playedPerSecond, workers }: PlaythroughState): number {
  const reserve = RENDER_RESERVE + RESERVE_FOR_ONE_WORKER / workers;
  let missing = 0;
  let wait = 0;
  for (const [position, frame] of order.entries()) {
    if (ready.has(frame)) continue;
    if (framesPerSecond <= 0) return Infinity;
    missing++;
    const finishedMs = missing * 1000 * reserve / framesPerSecond + START_MARGIN_MS;
    wait = Math.max(wait, finishedMs - position * 1000 / playedPerSecond);
  }
  return wait;
}
