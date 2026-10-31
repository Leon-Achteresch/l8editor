import { useRef } from "react";
import { useElementWidth } from "./hooks/use-element-width";
import { timelineTicks } from "./lib/timeline-scale";
import type { TimelineRulerProps } from "./types/ruler";

export function TimelineRuler({ duration, frameRate, position, busy, active, execute, onDraft }: TimelineRulerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  const ticks = timelineTicks(duration, frameRate, width);
  const commit = (value: string) => { void execute("time.set", { time: Number(value) }); onDraft(null); };
  return <div className="layer-timeline-ruler" ref={ref}>
    <div aria-hidden="true" className="layer-ruler-labels">{ticks.map((tick) => <span key={tick.frame} style={{ left: `${tick.position}%` }}>{tick.label}</span>)}</div>
    <input aria-label="Zeitposition" type="range" min={0} max={Math.max(0, duration - 1 / frameRate)} step={1 / frameRate} value={position} disabled={busy || !active}
      onChange={(event) => onDraft(Number(event.target.value))} onBlur={() => onDraft(null)} onPointerUp={(event) => commit(event.currentTarget.value)}
      onKeyUp={(event) => { if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) commit(event.currentTarget.value); }} />
  </div>;
}
