// Reading a loop range must never commit or replace an unfinished Inspector value.
export function requireSavedPropertyDrafts() {
  if(document.querySelector('.editor form[data-editor-draft-dirty="true"]'))throw new Error("Offene Eingabe zuerst übernehmen oder verwerfen.");
}
