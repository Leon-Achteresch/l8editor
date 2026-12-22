import { TimelineRuler } from "./TimelineRuler";
import { timelinePercent } from "./lib/timeline-scale";
import type { TimelineNavigationProps } from "./types/ruler";

export function TimelineNavigation({ workArea, ...ruler }: TimelineNavigationProps) {
  const [start, end] = workArea ?? [0, ruler.duration];
  return <div className="layer-time-navigation">
    <TimelineRuler {...ruler} />
    <div className="layer-work-area" aria-label="Arbeitsbereich">
      <span style={{ left: `${timelinePercent(start, ruler.duration)}%`, width: `${timelinePercent(end - start, ruler.duration)}%` }} />
    </div>
  </div>;
}
