import { timelineTimecode } from "../lib/timeline-timecode";
import type { TimelineCutPreviewProps } from "./types/cut-preview";

export function TimelineCutPreview({ time, duration, frameRate, valid, pending = false }: TimelineCutPreviewProps) {
  return <span className="timeline-cut-preview" data-valid={valid} data-pending={pending} aria-hidden="true"
    style={{ left: `${time / duration * 100}%` }}>
    <span className="timeline-cut-time" data-align={time > duration * .8 ? "end" : "start"}>
      {timelineTimecode(time, frameRate)}
    </span>
  </span>;
}
