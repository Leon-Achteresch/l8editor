import { timelinePercent } from "./lib/timeline-scale";
import type { TimelinePlayheadProps } from "./types/ruler";

export function TimelinePlayhead({ position, duration }: TimelinePlayheadProps) {
  return <div className="layer-playhead-area" aria-hidden="true"><i style={{ left: `${timelinePercent(position, duration)}%` }} /></div>;
}
