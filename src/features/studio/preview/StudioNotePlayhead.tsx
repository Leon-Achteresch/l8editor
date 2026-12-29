import { usePreviewTime } from "@/editor/playback/hooks/use-preview-time";
import { timelinePercent } from "@/editor/timeline/lib/timeline-scale";
import type { StudioNotePlayheadProps } from "./types/studio-notes";

export function StudioNotePlayhead({ clock, time, duration }: StudioNotePlayheadProps) {
  const current = usePreviewTime(clock, time);
  return <span className="studio-note-playhead" style={{ left: `${timelinePercent(Math.min(current, duration), duration)}%` }} aria-hidden="true" />;
}
