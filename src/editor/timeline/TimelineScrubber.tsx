import { snapTimelineTime } from "./lib/timeline-scale";
import { timelineTimecode } from "./lib/timeline-timecode";
import { Input } from "@/components/ui/input";
import { useTimelineScrubber } from "./hooks/use-timeline-scrubber";
import type { TimelineScrubberProps } from "./types/scrubber";

export function TimelineScrubber(props: TimelineScrubberProps) {
  const scrubber = useTimelineScrubber(props);
  const lastTime = snapTimelineTime(props.duration, props.duration, props.frameRate);
  return <Input data-studio-control="field" aria-label="Zeitposition" type="range" min={0} max={Math.round(lastTime * props.frameRate)} step={1}
    aria-valuetext={timelineTimecode(props.position, props.frameRate)} data-time-frame-rate={props.frameRate}
    value={Math.round(props.position * props.frameRate)} disabled={props.disabled}
    onChange={(event) => scrubber.change(Number(event.target.value) / props.frameRate)}
    onPointerDown={scrubber.pointerDown} onPointerMove={scrubber.pointerMove}
    onPointerUp={(event) => { scrubber.pointerUp(event); event.currentTarget.closest<HTMLElement>(".timeline-workspace")?.focus({ preventScroll: true }); }}
    onPointerCancel={scrubber.cancel} onLostPointerCapture={scrubber.blur} onBlur={scrubber.blur}
    onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); scrubber.cancel(); } }}
    onKeyUp={(event) => scrubber.keyUp(event.key)} />;
}
