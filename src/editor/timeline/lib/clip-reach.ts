import type { TimelineClip } from "../types/timeline-track";

const LONGEST_COMPOSITION = 86_400;
const FRAME_TOLERANCE = 1e-6;

export function clipReach(clip: TimelineClip, duration: number, frameRate: number) {
  const limit = Math.max(duration, clip.out);
  const endsWithComposition = Math.abs(clip.out - duration) * frameRate < 0.5;
  if (!endsWithComposition || clip.audioOnly || clip.sourceEnd === undefined) return limit;
  if (clip.sourceEnd === null) return LONGEST_COMPOSITION;
  return Math.max(limit, Math.floor(clip.sourceEnd * frameRate + FRAME_TOLERANCE) / frameRate);
}
