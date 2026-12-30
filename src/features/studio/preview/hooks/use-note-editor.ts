import { useEffect, useEffectEvent, useState } from "react";
import { draftKey } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import type { StudioNote } from "../../types/studio-context";
import type { EditedNote, NoteEditor, NoteEditorOptions, NoteRange } from "../types/studio-notes";

export function useNoteEditor({ comp, onSeek }: Pick<NoteEditorOptions, "comp" | "onSeek">): NoteEditor {
  const { addNote, updateNote, removeNote } = useStudioStore.getState();
  const [edited, setEdited] = useState<EditedNote | null>(null);
  const shown = edited?.note.comp === comp ? edited : null;
  const chat = () => draftKey(useStudioStore.getState());
  const finish = () => {
    setEdited(null);
    const text = shown?.note.text.trim();
    if (!shown || !text) return;
    (shown.known ? updateNote : addNote)({ ...shown.note, text }, shown.chat);
  };
  const keep = useEffectEvent(finish);
  useEffect(() => () => keep(), []);
  return {
    edited: shown,
    start: ({ from, to }: NoteRange) => {
      setEdited({ chat: chat(), known: false, note: { id: crypto.randomUUID(), comp, from, to, x: null, y: null, text: "" } });
      onSeek(from);
    },
    open: (note: StudioNote) => { setEdited({ chat: chat(), known: true, note }); onSeek(note.from); },
    change: (patch) => setEdited((current) => current && { ...current, note: { ...current.note, ...patch } }),
    finish,
    cancel: () => setEdited(null),
    remove: () => { setEdited(null); if (shown?.known) removeNote(shown.note.id, shown.chat); },
  };
}
