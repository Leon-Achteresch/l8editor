import type { PreviewClock } from "../../playback/types/preview";
import type { TimelineScrubberProps } from "./scrubber";

export interface TimelinePosition {
  clock?: PreviewClock;
  time: number;
  draft: number | null;
  duration: number;
  frameRate: number;
}

export interface LiveTimelineScrubberProps extends Omit<TimelineScrubberProps, "position">, TimelinePosition {}
