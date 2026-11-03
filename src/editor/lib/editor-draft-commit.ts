import type { EditorDraftCommitRequest } from "../types/editor-draft";

export const EDITOR_DRAFT_COMMIT = "l8:commit-editor-draft";
export const EDITOR_COMMAND_IDLE = "l8:wait-editor-idle";
export const EDITOR_SAVED_STATE = "l8:refresh-saved-editor-state";

export function isEditorDraftCommit(event: Event): event is CustomEvent<EditorDraftCommitRequest> {
  const detail: unknown = event instanceof CustomEvent ? event.detail : null;
  return typeof detail === "object" && detail !== null && "respond" in detail && typeof detail.respond === "function";
}

function requestCommit(target: EventTarget, event: string) {
  let result: Promise<boolean> | undefined;
  target.dispatchEvent(new CustomEvent<EditorDraftCommitRequest>(event, {
    detail: { respond: (commit) => { result = commit; } },
  }));
  return result ?? Promise.resolve(true);
}

export async function commitEditorDrafts() {
  if (!await requestCommit(window, EDITOR_COMMAND_IDLE)) return false;
  const forms = [...document.querySelectorAll<HTMLFormElement>('.editor form[data-editor-draft]')]
    .filter((form) => !form.closest('[inert], [hidden]'));
  // Capture every draft before any successful write refreshes the other forms.
  const results = await Promise.all(forms.map((form) => requestCommit(form, EDITOR_DRAFT_COMMIT)));
  return results.every(Boolean);
}

export function refreshSavedEditorState() {
  return requestCommit(window, EDITOR_SAVED_STATE);
}
