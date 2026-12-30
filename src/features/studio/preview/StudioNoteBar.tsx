import { useRef, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { snapTimelineTime, timelinePercent } from "@/editor/timeline/lib/timeline-scale";
import { useStudioStore } from "../lib/studio-store";
import { useNoteGesture } from "./hooks/use-note-gesture";
import { noteTime } from "./lib/note-time";
import { StudioNoteForm } from "./StudioNoteForm";
import { StudioNoteMarker } from "./StudioNoteMarker";
import { StudioNotePlayhead } from "./StudioNotePlayhead";
import type { StudioNoteBarProps } from "./types/studio-notes";
import "./studio-notes.css";

export function StudioNoteBar({ editor, notes, numbers, clock, time, duration, frameRate, disabled }: StudioNoteBarProps) {
  const updateNote = useStudioStore((state) => state.updateNote);
  const { range, hover, handlers } = useNoteGesture({ duration, frameRate, disabled, onPick: editor.start });
  const { edited } = editor;
  const addButton = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState(0);
  const center = edited ? (edited.note.from + (edited.note.to ?? edited.note.from)) / 2 : anchor;
  if (center !== anchor) setAnchor(center);
  const drafted = range ?? (edited && !edited.known ? edited.note : null);
  const percent = (at: number) => timelinePercent(Math.min(at, duration), duration);
  return <div className="studio-note-bar" role="group" aria-label="Notizen zum Video">
    <div className="studio-note-head"><IconButton ref={addButton} icon={<MessageSquarePlus size={14} />} title="Notiz an dieser Stelle" tooltip="Notiz am Abspielkopf anlegen" tooltipSide="top" disabled={disabled} onClick={() => editor.start({ from: snapTimelineTime(clock?.getTime() ?? time, duration, frameRate), to: null })} /><span>Notizen</span></div>
    <Popover open={edited !== null} onOpenChange={(open) => { if (!open) editor.finish(); }}>
      <div className="studio-note-track" data-disabled={disabled || undefined} {...handlers}>
        {!notes.length && !drafted && hover === null && <span className="studio-note-hint">Klicken oder ziehen: Notiz für die KI</span>}
        <StudioNotePlayhead clock={clock} time={time} duration={duration} />
        {hover !== null && <span className="studio-note-hover" data-late={hover > duration * 0.8 || undefined} style={{ left: `${percent(hover)}%` }} aria-hidden="true"><span>{noteTime(hover)}</span></span>}
        {drafted && <span className="studio-note-draft" data-range={drafted.to === null ? undefined : true} style={{ left: `${percent(drafted.from)}%`, width: drafted.to === null ? undefined : `${percent(drafted.to) - percent(drafted.from)}%` }} aria-hidden="true" />}
        {notes.map((note) => <StudioNoteMarker key={note.id} note={note} number={numbers.get(note.id) ?? 0} duration={duration} frameRate={frameRate} open={edited?.note.id === note.id}
          onOpen={() => editor.open(note)} onMove={(moved) => updateNote({ ...note, ...moved })} />)}
        <PopoverAnchor asChild><span className="studio-note-anchor" style={{ left: `${percent(center)}%` }} aria-hidden="true" /></PopoverAnchor>
      </div>
      <PopoverContent side="bottom" sideOffset={4} collisionPadding={8} className="studio-note-popover" aria-label={edited?.known ? "Notiz bearbeiten" : "Neue Notiz"} onEscapeKeyDown={(event) => { event.preventDefault(); editor.cancel(); }}
        onCloseAutoFocus={(event) => { event.preventDefault(); if (document.activeElement === document.body) addButton.current?.focus(); }}>
        {edited && <StudioNoteForm key={edited.note.id} editor={editor} edited={edited} />}
      </PopoverContent>
    </Popover>
  </div>;
}
