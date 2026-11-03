import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { EDITOR_DRAFT_COMMIT, isEditorDraftCommit } from "../lib/editor-draft-commit";

export function useEditorDraftCommit(dirty: boolean, save: () => Promise<boolean>) {
  const formRef = useRef<HTMLFormElement>(null);
  const commit = useEffectEvent(() => dirty ? save() : Promise.resolve(true));
  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const handle = (event: Event) => { if (isEditorDraftCommit(event)) event.detail.respond(commit()); };
    form.addEventListener(EDITOR_DRAFT_COMMIT, handle);
    return () => form.removeEventListener(EDITOR_DRAFT_COMMIT, handle);
  }, []);
  return formRef;
}
