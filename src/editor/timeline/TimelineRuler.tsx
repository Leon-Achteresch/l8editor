import { TimelineScrubber } from "./TimelineScrubber";
import { useRef } from "react";
import { useElementWidth } from "./hooks/use-element-width";
import { timelineTicks } from "./lib/timeline-scale";
import type { TimelineRulerProps } from "./types/ruler";

export function TimelineRuler({ duration, frameRate, position, busy, active, execute, onDraft, scrub }: TimelineRulerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  const ticks = timelineTicks(duration, frameRate, width);
  return <div className="layer-timeline-ruler" ref={ref}>
    <div aria-hidden="true" className="layer-ruler-labels">{ticks.map((tick) => <span key={tick.frame} style={{ left: `${tick.position}%` }}>{tick.label}</span>)}</div>
    <TimelineScrubber max={Math.max(0, duration - 1 / frameRate)} frameRate={frameRate} position={position}
      disabled={busy || !active} execute={execute} onDraft={onDraft} scrub={scrub} />
  </div>;
}
