import type { JoinGrip, JoinLimits, JoinShares } from "../types/transitions";

export const MAX_TRANSITION_SECONDS = 60;
export const DRAG_THRESHOLD = 3;

const secondsFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

export function wholeFrames(seconds: number, frameRate: number) {
  return Math.round(seconds * frameRate);
}

export function snapToFrame(seconds: number, frameRate: number) {
  return wholeFrames(seconds, frameRate) / frameRate;
}

export function formatEdgeDuration(seconds: number, frameRate: number) {
  const frames = wholeFrames(seconds, frameRate);
  return `${secondsFormat.format(seconds)} s · ${frames} ${frames === 1 ? "Bild" : "Bilder"}`;
}

export function fadeLength(base: number, moved: number, limit: number, frameRate: number) {
  const frames = Math.floor(Math.min(limit, MAX_TRANSITION_SECONDS) * frameRate + 1e-6);
  return Math.max(0, Math.min(frames, wholeFrames(base + moved, frameRate))) / frameRate;
}

export const FREE_JOIN: JoinLimits = [MAX_TRANSITION_SECONDS, MAX_TRANSITION_SECONDS];

function growthLimit(limit: number, current: number, frameRate: number) {
  return Math.max(current, Math.floor(Math.min(limit, MAX_TRANSITION_SECONDS) * frameRate + 1e-6));
}

export function moveJoin(shares: JoinShares, grip: JoinGrip, moved: number, frameRate: number, limits: JoinLimits): JoinShares {
  const step = wholeFrames(moved, frameRate);
  const before = wholeFrames(shares.before, frameRate);
  const after = wholeFrames(shares.after, frameRate);
  const mostBefore = growthLimit(limits[0], before, frameRate);
  const mostAfter = growthLimit(limits[1], after, frameRate);
  const seconds = (first: number, second: number) => ({ before: first / frameRate, after: second / frameRate });
  if (grip === "before") return seconds(Math.min(mostBefore, Math.max(after > 0 ? 0 : 1, before - step)), after);
  if (grip === "after") return seconds(before, Math.min(mostAfter, Math.max(before > 0 ? 0 : 1, after + step)));
  const shift = Math.max(-after, before - mostBefore, Math.min(before, mostAfter - after, step));
  return seconds(before - shift, after + shift);
}
