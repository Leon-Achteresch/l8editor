import type { LiveTimelineScrubberProps } from "./position";

export interface TimelineRulerProps extends Omit<LiveTimelineScrubberProps, "disabled"> {
  duration: number;
  busy: boolean;
  active: boolean;
}

export interface TimelineNavigationProps extends TimelineRulerProps {
  workArea?: readonly [number, number];
}
