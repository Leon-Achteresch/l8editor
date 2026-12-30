import type { StudioDraft } from "../types/studio-draft";
import type { StudioData } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";
import { EMPTY_DRAFT, NEW_THREAD, readDrafts } from "./studio-drafts";
import { metaOf, pathKey, withThreadMeta } from "./studio-lists";
import { threadCard } from "./studio-card";
import { readSettings } from "./studio-settings";

export function initialStudioData(): StudioData {
  const drafts = readDrafts();
  return {
    projects: [], projectsStatus: "loading", projectsError: null,
    threads: {}, activeThreadId: null, newThreadProject: null, loadError: null,
    runningThreadId: null, waitingThreadIds: [], failedThreadIds: [], interruptedThreadIds: [], queuedThreadIds: [],
    draft: drafts[NEW_THREAD] ?? EMPTY_DRAFT, drafts,
    run: null, approvals: [], problems: {},
    target: null, shared: {}, settings: readSettings(), watching: false,
  };
}

function stable(previous: string[], next: string[]) {
  return previous.length === next.length && previous.every((id, index) => id === next[index]) ? previous : next;
}

function waitingThreads({ threads, run, approvals }: StudioData) {
  const asked = Object.values(threads).filter((thread) => thread.id !== run?.thread && threadCard(thread)).map((thread) => thread.id);
  return [...new Set([...approvals.map((approval) => approval.thread), ...asked])];
}

export function derivedData(data: StudioData): Pick<StudioData, "runningThreadId" | "waitingThreadIds" | "failedThreadIds" | "interruptedThreadIds" | "queuedThreadIds"> {
  const queued = Object.values(data.threads).filter((thread) => thread.queue.some((message) => message.id !== data.run?.message));
  const interrupted = Object.keys(data.problems).filter((id) => data.problems[id]?.kind === "interrupted");
  return {
    runningThreadId: data.run?.thread ?? null,
    waitingThreadIds: stable(data.waitingThreadIds, waitingThreads(data)),
    failedThreadIds: stable(data.failedThreadIds, Object.keys(data.problems).filter((id) => !interrupted.includes(id))),
    interruptedThreadIds: stable(data.interruptedThreadIds, interrupted),
    queuedThreadIds: stable(data.queuedThreadIds, queued.map((thread) => thread.id)),
  };
}

export function newDraftKey(project: string | null) {
  return project === null ? NEW_THREAD : `${NEW_THREAD}:${pathKey(project)}`;
}

export function draftKey({ activeThreadId, newThreadProject }: Pick<StudioData, "activeThreadId" | "newThreadProject">) {
  return activeThreadId ?? newDraftKey(newThreadProject);
}

export function withDraft(state: StudioData, key: string, draft: StudioDraft): Pick<StudioData, "draft" | "drafts"> {
  return { drafts: { ...state.drafts, [key]: draft }, draft: draftKey(state) === key ? draft : state.draft };
}

export function withActiveDraft(state: StudioData, draft: StudioDraft) {
  return withDraft(state, draftKey(state), draft);
}

export function withThread(state: StudioData, thread: StudioThread): Pick<StudioData, "threads" | "projects"> {
  return { threads: { ...state.threads, [thread.id]: thread }, projects: withThreadMeta(state.projects, metaOf(thread)) };
}

export function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([id]) => id !== key));
}
