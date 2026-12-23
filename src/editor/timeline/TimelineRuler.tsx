import { CacheBar } from "../playback/CacheBar";
import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { LiveTimelineScrubber } from "./LiveTimelineScrubber";
import { useRef } from "react";
import { useElementWidth } from "./hooks/use-element-width";
import { timelineFrameTickSpacing, timelineTicks } from "./lib/timeline-scale";
import type { CSSProperties } from "react";
import type { TimelineRulerProps } from "./types/ruler";

export function TimelineRuler({ duration, frameRate, clock, time, draft, busy, active, execute, onDraft, scrub, cache }: TimelineRulerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  const ticks = timelineTicks(duration, frameRate, width);
  const style: CSSProperties & Record<"--ruler-tick-spacing", string> = { "--ruler-tick-spacing": `${timelineFrameTickSpacing(duration, frameRate, width)}%` };
  return <div className="layer-timeline-ruler" {...guideAnchor("timeline.ruler")} ref={ref} style={style}>
    <div aria-hidden="true" className="layer-ruler-labels">{ticks.map((tick) => <span key={tick.frame} style={{ left: `${tick.position}%` }}>{tick.label}</span>)}</div>
    {cache && <CacheBar cache={cache} duration={duration} frameRate={frameRate} />}
    <LiveTimelineScrubber duration={duration} frameRate={frameRate} clock={clock} time={time} draft={draft}
      disabled={busy || !active} execute={execute} onDraft={onDraft} scrub={scrub} />
  </div>;
}
