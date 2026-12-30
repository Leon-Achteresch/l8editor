import { Crosshair, Trash2, X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { Button } from "@/components/ui/button";
import { noteSpan } from "./lib/note-time";
import type { StudioNoteFormProps } from "./types/studio-notes";

export function StudioNoteForm({ editor, edited: { note, known } }: StudioNoteFormProps) {
  const pinned = note.x !== null;
  return <form className="studio-note-form" onSubmit={(event) => { event.preventDefault(); editor.finish(); }}>
    <div className="studio-note-form-top">
      <strong>{noteSpan(note)}</strong>
      <span className="studio-note-place" data-pinned={pinned || undefined}><Crosshair size={12} aria-hidden="true" />{pinned ? "Bildstelle markiert" : "Ins Bild klicken für eine Stelle"}</span>
      {pinned && <IconButton size="icon-xs" icon={<X size={12} />} title="Bildstelle entfernen" tooltip="Die Notiz gilt dann für das ganze Bild" onClick={() => editor.change({ x: null, y: null })} />}
    </div>
    <MotionTextarea aria-label="Notiz" autoFocus rows={2} placeholder="Was soll hier anders werden?" value={note.text} onChange={(event) => editor.change({ text: event.target.value })}
      onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); editor.finish(); } }} />
    <div className="studio-note-form-actions">
      {known && <IconButton icon={<Trash2 size={14} />} title="Notiz entfernen" tooltip="Notiz entfernen" onClick={editor.remove} />}
      <Button type="submit" size="sm" disabled={!note.text.trim()}>{known ? "Übernehmen" : "Notiz hinzufügen"}</Button>
    </div>
  </form>;
}
