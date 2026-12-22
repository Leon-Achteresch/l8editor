import { usePreviewTime } from "../../playback/hooks/use-preview-time";
import { snapTimelineTime } from "../lib/timeline-scale";
import type { TimelinePosition } from "../types/position";

export function useTimelinePosition({ clock, time, draft, duration, frameRate }: TimelinePosition): number {
  const current = usePreviewTime(clock, time);
  return snapTimelineTime(draft ?? current, duration, frameRate);
}
