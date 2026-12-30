import type { StudioData } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";

export function activeThread({ threads, activeThreadId }: StudioData): StudioThread | null {
  return activeThreadId === null ? null : threads[activeThreadId] ?? null;
}

export function activeApproval({ approvals, activeThreadId }: StudioData) {
  return approvals.find((candidate) => candidate.thread === activeThreadId);
}
