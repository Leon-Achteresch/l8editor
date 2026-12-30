import { useEffect } from "react";
import { tellAway } from "../../lib/studio-away-notice";
import { useStudioStore } from "../../lib/studio-store";
import { showConversation } from "../lib/show-conversation";

async function showWaiting(id: string) {
  if (await showConversation()) return;
  const { threads, openThread } = useStudioStore.getState();
  if (threads[id]) tellAway("waiting", threads[id].title, () => { void openThread(id); void showWaiting(id); });
}

export function useWaitingAnswer() {
  const waiting = useStudioStore(({ waitingThreadIds, activeThreadId }) => waitingThreadIds.find((id) => id === activeThreadId));
  useEffect(() => { if (waiting) void showWaiting(waiting); }, [waiting]);
}
