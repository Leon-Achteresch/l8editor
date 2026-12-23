import type { ReferenceRange } from "../types/reference-video";

export const MAX_RANGE_SECONDS = 60;
export const MIN_RANGE_SECONDS = 0.5;

export function slideRange(before: ReferenceRange, [start = before.start, end = before.end]: number[]): ReferenceRange {
  if (end - start <= MAX_RANGE_SECONDS) return { start, end };
  return start === before.start ? { start: end - MAX_RANGE_SECONDS, end } : { start, end: start + MAX_RANGE_SECONDS };
}
