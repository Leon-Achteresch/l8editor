import { useTimelinePosition } from "./hooks/use-timeline-position";
import { timelinePercent } from "./lib/timeline-scale";
import type { TimelinePosition } from "./types/position";

export function TimelinePlayhead(props: TimelinePosition) {
  const position = useTimelinePosition(props);
  return <div className="layer-playhead-area" aria-hidden="true"><i style={{ left: `${timelinePercent(position, props.duration)}%` }} /></div>;
}
