import type { StudioDraft } from "../types/studio-draft";
import type { StudioDraftActions, StudioUpdate } from "../types/studio-state";
import { EMPTY_DRAFT } from "./studio-drafts";
import { draftKey, withDraft } from "./studio-state";

export function createDraftActions(update: StudioUpdate): StudioDraftActions {
  function changeDraft(patch: Partial<StudioDraft> | ((draft: StudioDraft) => Partial<StudioDraft>), chat?: string) {
    update((state) => {
      const key = chat ?? draftKey(state);
      const draft = key === draftKey(state) ? state.draft : state.drafts[key] ?? EMPTY_DRAFT;
      return withDraft(state, key, { ...draft, ...(typeof patch === "function" ? patch(draft) : patch) });
    });
  }

  return {
    changeDraft,
    addNote: (note, chat) => changeDraft(({ notes }) => ({ notes: [...notes.filter((known) => known.id !== note.id), note] }), chat),
    updateNote: (note, chat) => changeDraft(({ notes }) => ({ notes: notes.map((known) => known.id === note.id ? note : known) }), chat),
    removeNote: (id, chat) => changeDraft(({ notes }) => ({ notes: notes.filter((note) => note.id !== id) }), chat),
  };
}
