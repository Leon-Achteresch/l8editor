import type { StudioDesk } from "../types/studio-desk";
import type { StudioData } from "../types/studio-state";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { deleteStudioThread } from "./studio-client";
import { EMPTY_DRAFT } from "./studio-drafts";
import { samePath, withoutThread } from "./studio-lists";
import { joinedDraft, returnedDraft } from "./studio-queue";
import { newDraftKey, withDraft, without, withThread } from "./studio-state";

function withoutStart(state: StudioData, thread: StudioThread, message: StudioQueuedMessage): Partial<StudioData> {
  const active = state.activeThreadId === thread.id;
  const key = newDraftKey(thread.project);
  const draft = joinedDraft(returnedDraft(message, returnedOnto(state, thread.id)), returnedOnto(state, key));
  const { drafts, draft: shown } = withDraft(state, key, draft);
  return {
    drafts: without(drafts, thread.id), threads: without(state.threads, thread.id), projects: withoutThread(state.projects, thread.id), problems: without(state.problems, thread.id),
    ...(active ? { activeThreadId: null, newThreadProject: thread.project, draft } : { draft: shown }),
  };
}

function returnedOnto(state: StudioData, key: string) {
  return state.drafts[key] ?? EMPTY_DRAFT;
}

function hasOtherChats({ projects }: StudioData, { id, project }: StudioThread) {
  return projects.some((known) => samePath(known.path, project) && known.threads.some((thread) => thread.id !== id));
}

export function giveBack({ read, update, save }: StudioDesk, id: string, given: StudioQueuedMessage, startsProject: boolean) {
  const thread = read().threads[id];
  if (!thread) return;
  const message = thread.queue.find((queued) => queued.id === given.id) ?? given;
  const queue = thread.queue.filter((queued) => queued.id !== given.id);
  const used = thread.transcript.messages.length > 0 || thread.versions.length > 0 || queue.length > 0;
  if (used || (!startsProject && !hasOtherChats(read(), thread))) {
    update((state) => ({
      ...withThread(state, { ...thread, queue }),
      ...(message.kind === "message" ? withDraft(state, id, returnedDraft(message, returnedOnto(state, id))) : {}),
    }));
    return;
  }
  update((state) => withoutStart(state, startsProject ? { ...thread, project: null } : thread, startsProject ? given : message));
  save(id).catch(() => undefined).then(() => deleteStudioThread(id)).catch((cause: unknown) => console.error("Der leere Chat konnte nicht entfernt werden.", cause));
}
