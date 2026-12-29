import type { StudioDesk } from "../types/studio-desk";
import type { StudioData } from "../types/studio-state";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { deleteStudioThread } from "./studio-client";
import { EMPTY_DRAFT } from "./studio-drafts";
import { withoutThread } from "./studio-lists";
import { returnedDraft } from "./studio-queue";
import { newDraftKey, withDraft, without, withThread } from "./studio-state";

function withoutStart(state: StudioData, thread: StudioThread, message: StudioQueuedMessage): Partial<StudioData> {
  const active = state.activeThreadId === thread.id;
  const key = newDraftKey(thread.project);
  const draft = returnedDraft(message, returnedOnto(state, key));
  const { drafts, draft: shown } = withDraft(state, key, draft);
  return {
    drafts: without(drafts, thread.id), threads: without(state.threads, thread.id), projects: withoutThread(state.projects, thread.id), problems: without(state.problems, thread.id),
    ...(active ? { activeThreadId: null, newThreadProject: thread.project, draft } : { draft: shown }),
  };
}

function returnedOnto(state: StudioData, key: string) {
  return state.drafts[key] ?? EMPTY_DRAFT;
}

export function giveBack({ read, update, save }: StudioDesk, id: string, given: StudioQueuedMessage) {
  const thread = read().threads[id];
  if (!thread) return;
  const message = thread.queue.find((queued) => queued.id === given.id) ?? given;
  const queue = thread.queue.filter((queued) => queued.id !== given.id);
  if (thread.transcript.messages.length || thread.versions.length || queue.length) {
    update((state) => ({
      ...withThread(state, { ...thread, queue }),
      ...(message.kind === "message" ? withDraft(state, id, returnedDraft(message, returnedOnto(state, id))) : {}),
    }));
    return;
  }
  update((state) => withoutStart(state, thread, message));
  save(id).catch(() => undefined).then(() => deleteStudioThread(id)).catch((cause: unknown) => console.error("Der leere Chat konnte nicht entfernt werden.", cause));
}
