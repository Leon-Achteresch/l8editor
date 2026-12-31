import type { StudioData } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";

export function activeThread({ threads, activeThreadId }: StudioData): StudioThread | null {
  return activeThreadId === null ? null : threads[activeThreadId] ?? null;
}

export function activeApproval({ approvals, activeThreadId, threads }: StudioData) {
  return approvals.find(({ thread }) => thread === activeThreadId || (activeThreadId !== null && threads[thread]?.parent?.thread === activeThreadId));
}
