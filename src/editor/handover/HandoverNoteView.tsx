import type { HandoverNoteViewProps } from "./types/handover";

export function HandoverNoteView({ note }: HandoverNoteViewProps) {
  const entries = [["Stand", note.status], ["Offene Punkte", note.open], ["Ansprechpartner", note.contact]].filter(([, text]) => text);
  if (entries.length === 0) return null;
  return <dl className="handover-note" tabIndex={0} aria-label="Übergabenotiz">
    {entries.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}
  </dl>;
}
