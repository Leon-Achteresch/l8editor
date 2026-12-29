import { TimelineRuler } from "./TimelineRuler";
import { TimelineMarkers } from "../markers/TimelineMarkers";
import { timelinePercent } from "./lib/timeline-scale";
import type { TimelineNavigationProps } from "./types/ruler";

export function TimelineNavigation({ workArea, markers, comp, ...ruler }: TimelineNavigationProps) {
  const [start, end] = workArea ?? [0, ruler.duration];
  return <div className="layer-time-navigation">
    <TimelineRuler {...ruler} />
    {markers && comp !== undefined && <TimelineMarkers markers={markers} comp={comp} duration={ruler.duration} frameRate={ruler.frameRate} busy={ruler.busy} execute={ruler.execute} />}
    <div className="layer-work-area" aria-label="Arbeitsbereich">
      <span style={{ left: `${timelinePercent(start, ruler.duration)}%`, width: `${timelinePercent(end - start, ruler.duration)}%` }} />
    </div>
  </div>;
}
