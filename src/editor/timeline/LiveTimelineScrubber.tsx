import { useTimelinePosition } from "./hooks/use-timeline-position";
import { TimelineScrubber } from "./TimelineScrubber";
import type { LiveTimelineScrubberProps } from "./types/position";

export function LiveTimelineScrubber({ clock, time, draft, ...props }: LiveTimelineScrubberProps) {
  const position = useTimelinePosition({ clock, time, draft, duration: props.duration, frameRate: props.frameRate });
  return <TimelineScrubber {...props} position={position} />;
}
