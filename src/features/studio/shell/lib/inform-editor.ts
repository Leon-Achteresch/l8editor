import { refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import { useBackgroundAnswersStore } from "@/stores/background-answers-store";
import { useStudioAttentionStore } from "@/stores/studio-attention-store";
import { tellAway } from "../../lib/studio-away-notice";
import type { useStudioStore } from "../../lib/studio-store";

function tellAnswers({ run, background, threads, stopThread }: ReturnType<typeof useStudioStore.getState>) {
  const answers = Object.values(background).flatMap(({ place, thread }) => {
    const { project, title } = threads[thread] ?? { project: null, title: "" };
    return place === "background" && project !== null ? [{ project, title, stop: () => stopThread(thread) }] : [];
  });
  const inApp = run && run.phase !== "restoring" ? threads[run.thread]?.title ?? "" : null;
  const { answers: known, inApp: shown } = useBackgroundAnswersStore.getState();
  if (inApp !== shown || known.length !== answers.length || known.some((answer, index) => answer.project !== answers[index].project || answer.title !== answers[index].title)) useBackgroundAnswersStore.setState({ answers, inApp });
}

export function informEditor(store: typeof useStudioStore) {
  return store.subscribe((state, previous) => {
    if (state.waitingThreadIds !== previous.waitingThreadIds) useStudioAttentionStore.setState({ waiting: state.waitingThreadIds.length > 0 });
    if (previous.run && !state.run) void refreshSavedEditorState();
    if (state.run !== previous.run || state.background !== previous.background || state.threads !== previous.threads) tellAnswers(state);
    const waiting = state.approvals.at(0)?.thread;
    const thread = waiting === undefined ? undefined : state.threads[waiting];
    if (thread && previous.watching && !state.watching) tellAway("waiting", thread.title, () => void state.openThread(thread.id));
  });
}
