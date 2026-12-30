import type { StudioThreadMeta } from "../../types/studio-thread";
import type { ThreadActivity, ThreadState } from "../types/studio-sidebar";

export const THREAD_STATE_LABELS: Record<ThreadState, string> = {
  waiting: "wartet auf dich",
  running: "arbeitet",
  queued: "eingereiht",
  failed: "Fehler",
  interrupted: "unterbrochen",
  unread: "ungelesen",
};

export function threadState(thread: StudioThreadMeta, { runningThreadId, waitingThreadIds, failedThreadIds, interruptedThreadIds, queuedThreadIds }: ThreadActivity): ThreadState | null {
  if (waitingThreadIds.includes(thread.id)) return "waiting";
  if (runningThreadId === thread.id) return "running";
  if (failedThreadIds.includes(thread.id)) return "failed";
  if (interruptedThreadIds.includes(thread.id)) return "interrupted";
  if (queuedThreadIds.includes(thread.id)) return "queued";
  return thread.unread ? "unread" : null;
}
