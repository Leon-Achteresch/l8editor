import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { Input } from "@/components/ui/input";
import type { HandoverNoteFieldsProps } from "./types/handover";

const MAX_NOTE_LENGTH = 4000;
const MAX_LINE_LENGTH = 200;

export function HandoverNoteFields({ note, onChange }: HandoverNoteFieldsProps) {
  return <>
    <label className="studio-field" data-wide>Stand
      <MotionTextarea className="handover-text" rows={2} maxLength={MAX_NOTE_LENGTH} value={note.status} onChange={(event) => onChange({ ...note, status: event.target.value })} />
    </label>
    <label className="studio-field" data-wide>Offene Punkte
      <MotionTextarea className="handover-text" rows={2} maxLength={MAX_NOTE_LENGTH} value={note.open} onChange={(event) => onChange({ ...note, open: event.target.value })} />
    </label>
    <label className="studio-field">Übergeben von
      <Input maxLength={MAX_LINE_LENGTH} placeholder="Freiwillig" value={note.from} onChange={(event) => onChange({ ...note, from: event.target.value })} />
    </label>
    <label className="studio-field">Ansprechpartner
      <Input maxLength={MAX_LINE_LENGTH} placeholder="Freiwillig" value={note.contact} onChange={(event) => onChange({ ...note, contact: event.target.value })} />
    </label>
  </>;
}
