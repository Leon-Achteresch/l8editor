import { refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import { useStudioAttentionStore } from "@/stores/studio-attention-store";
import { tellAway } from "../../lib/studio-away-notice";
import type { useStudioStore } from "../../lib/studio-store";

export function informEditor(store: typeof useStudioStore) {
  return store.subscribe((state, previous) => {
    if (state.waitingThreadIds !== previous.waitingThreadIds) useStudioAttentionStore.setState({ waiting: state.waitingThreadIds.length > 0 });
    if (previous.run && !state.run) void refreshSavedEditorState();
    const waiting = state.approvals.at(0)?.thread;
    const thread = waiting === undefined ? undefined : state.threads[waiting];
    if (thread && previous.watching && !state.watching) tellAway("waiting", thread.title, () => void state.openThread(thread.id));
  });
}
