import type { FrameRange } from "../types/frame-cache";

export function frameRanges(frames: Iterable<number>): FrameRange[] {
  const ranges: FrameRange[] = [];
  for (const frame of [...frames].sort((left, right) => left - right)) {
    const last = ranges.at(-1);
    if (last && frame <= last[1] + 1) last[1] = Math.max(last[1], frame);
    else ranges.push([frame, frame]);
  }
  return ranges;
}
