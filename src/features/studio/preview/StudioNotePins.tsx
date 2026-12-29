import { createPortal } from "react-dom";
import { usePreviewTime } from "@/editor/playback/hooks/use-preview-time";
import type { StudioNotePinsProps } from "./types/studio-notes";

export function StudioNotePins({ stage, notes, numbers, edited, clock, time, frameRate, width, height }: StudioNotePinsProps) {
  const now = usePreviewTime(clock, time);
  const frame = 1 / frameRate;
  const drawn = edited ? [...notes.filter((note) => note.id !== edited.note.id), edited.note] : notes;
  const visible = drawn.filter((note) => note.x !== null && note.y !== null
    && (note.id === edited?.note.id || (now > note.from - frame / 2 && now < (note.to ?? note.from) + frame / 2)));
  return stage && visible.length > 0 ? createPortal(<div className="studio-note-pins" aria-hidden="true">
    {visible.map((note) => <span key={note.id} style={{ left: `${(note.x ?? 0) / width * 100}%`, top: `${(note.y ?? 0) / height * 100}%` }}>{numbers.get(note.id) ?? numbers.size + 1}</span>)}
  </div>, stage) : null;
}
