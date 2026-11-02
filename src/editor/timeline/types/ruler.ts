import type { TimelineScrubberProps } from "./scrubber";

export interface TimelineRulerProps extends Omit<TimelineScrubberProps, "max" | "disabled"> {
  duration: number;
  busy: boolean;
  active: boolean;
}
