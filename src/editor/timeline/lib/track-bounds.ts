import type { TimelineClip } from "../types/timeline-track";

const SAME_TIME = 1e-6;

export function trackBounds(clip: TimelineClip, clips: readonly TimelineClip[]) {
  const others = clips.filter((other) => other.id !== clip.id);
  return {
    start: Math.max(0, ...others.filter((other) => other.out <= clip.in + SAME_TIME).map((other) => other.out)),
    end: Math.min(Infinity, ...others.filter((other) => other.in >= clip.out - SAME_TIME).map((other) => other.in)),
  };
}
