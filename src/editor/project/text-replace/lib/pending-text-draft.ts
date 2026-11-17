// A read-only guard: searching must not commit or discard an Inspector draft.
export function requireSavedTextDrafts() {
  if (document.querySelector('.editor form[data-text-draft-dirty="true"]')) {
    throw new Error("Texteingabe zuerst übernehmen oder verwerfen.");
  }
}
