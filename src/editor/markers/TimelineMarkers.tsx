import { memo, useMemo, useRef } from "react";
import { useElementWidth } from "../timeline/hooks/use-element-width";
import { TimelineMarker } from "./TimelineMarker";
import { crowdedMarkers } from "./lib/crowded-markers";
import type { TimelineMarkersProps } from "./types/markers";
import "./markers.css";

export const TimelineMarkers = memo(function TimelineMarkers({ markers, ...props }: TimelineMarkersProps) {
  const group = useRef<HTMLDivElement>(null);
  const width = useElementWidth(group);
  const crowded = useMemo(() => crowdedMarkers(markers, width / props.duration), [markers, width, props.duration]);
  return <div ref={group} className="timeline-markers" role="group" aria-label="Marker" hidden={!markers.length}>
    {markers.map((marker) => <TimelineMarker key={`${marker.index}:${marker.time}`} marker={marker} crowded={crowded.has(marker.index)} {...props} />)}
  </div>;
});
