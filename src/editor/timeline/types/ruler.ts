import type { TimelineScrubberProps } from "./scrubber";

export interface TimelineRulerProps extends Omit<TimelineScrubberProps, "max" | "disabled"> {
  duration: number;
  busy: boolean;
  active: boolean;
}

export interface TimelineNavigationProps extends TimelineRulerProps {
  workArea?: readonly [number, number];
}

export interface TimelinePlayheadProps {
  position: number;
  duration: number;
}
