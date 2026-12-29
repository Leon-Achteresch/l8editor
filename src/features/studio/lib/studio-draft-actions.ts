import type { StudioDraftActions, StudioRead, StudioUpdate } from "../types/studio-state";
import { withActiveDraft } from "./studio-state";

export function createDraftActions(update: StudioUpdate, _read: StudioRead): StudioDraftActions {
  return {
    changeDraft: (patch) => update((state) => withActiveDraft(state, { ...state.draft, ...patch })),
    addNote: (note) => update((state) => withActiveDraft(state, { ...state.draft, notes: [...state.draft.notes.filter((known) => known.id !== note.id), note] })),
    updateNote: (note) => update((state) => withActiveDraft(state, { ...state.draft, notes: state.draft.notes.map((known) => known.id === note.id ? note : known) })),
    removeNote: (id) => update((state) => withActiveDraft(state, { ...state.draft, notes: state.draft.notes.filter((note) => note.id !== id) })),
  };
}
