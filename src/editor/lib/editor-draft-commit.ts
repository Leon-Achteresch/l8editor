import type { EditorDraftCommitRequest } from "../types/editor-draft";

export const EDITOR_DRAFT_COMMIT = "l8:commit-editor-draft";

export function isEditorDraftCommit(event: Event): event is CustomEvent<EditorDraftCommitRequest> {
  const detail: unknown = event instanceof CustomEvent ? event.detail : null;
  return typeof detail === "object" && detail !== null && "respond" in detail && typeof detail.respond === "function";
}

export async function commitActiveEditorDraft() {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !active.closest('.editor:not([inert])')) return true;
  const form = active.closest<HTMLFormElement>("form[data-editor-draft]");
  if (!form) return true;
  let result: Promise<boolean> | undefined;
  form.dispatchEvent(new CustomEvent<EditorDraftCommitRequest>(EDITOR_DRAFT_COMMIT, {
    detail: { respond: (commit) => { result = commit; } },
  }));
  return result ? await result : true;
}
