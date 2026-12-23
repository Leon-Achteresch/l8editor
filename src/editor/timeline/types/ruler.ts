import type { FrameCache } from "../../playback/types/frame-cache";
import type { LiveTimelineScrubberProps } from "./position";
import type { CompMarker } from "../../markers/types/markers";

export interface TimelineRulerProps extends Omit<LiveTimelineScrubberProps, "disabled"> {
  duration: number;
  busy: boolean;
  active: boolean;
  cache?: FrameCache;
}

export interface TimelineNavigationProps extends TimelineRulerProps {
  workArea?: readonly [number, number];
  markers?: CompMarker[];
  comp?: number;
}
