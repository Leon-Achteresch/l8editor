import type { KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { snapTimelineTime, timelinePercent } from "@/editor/timeline/lib/timeline-scale";
import { noteSpan, orderedRange } from "./lib/note-time";
import type { StudioNoteMarkerProps } from "./types/studio-notes";

export function StudioNoteMarker({ note, number, duration, frameRate, open, onOpen, onMove }: StudioNoteMarkerProps) {
  const { from, to } = note;
  const start = timelinePercent(Math.min(from, duration), duration);
  const end = timelinePercent(Math.min(to ?? from, duration), duration);
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!direction || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    const shifted = (time: number) => snapTimelineTime(time + direction / frameRate, duration, frameRate);
    if (event.shiftKey) onMove(orderedRange(from, Math.max(from, shifted(to ?? from))));
    else onMove({ from: shifted(from), to: to === null ? null : shifted(to) });
  };
  return <Button variant="ghost" className="studio-note-marker" data-range={to === null ? undefined : true} data-open={open || undefined} style={{ left: `${start}%`, width: to === null ? undefined : `${end - start}%` }}
    aria-label={`Notiz ${number}, ${noteSpan(note)}: ${note.text}`} aria-description="Pfeiltasten verschieben, mit Umschalt den Zeitraum ändern" aria-haspopup="dialog" aria-expanded={open}
    title={note.text} onClick={onOpen} onKeyDown={move}><span>{number}</span></Button>;
}
