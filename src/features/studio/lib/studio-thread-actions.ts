import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioRead, StudioThreadActions, StudioUpdate } from "../types/studio-state";
import type { StudioThreadPatch } from "../types/studio-thread-patch";
import { deleteStudioThread, loadStudioProjects, loadStudioThread, updateStudioThread } from "./studio-client";
import { EMPTY_DRAFT } from "./studio-drafts";
import { findMeta, metaOf, withoutThread, withThreadMeta } from "./studio-lists";
import { interruption, recoveredThread } from "./studio-recovery";
import { draftKey, without, withThread } from "./studio-state";

export function createThreadActions(update: StudioUpdate, read: StudioRead, abandon: (thread: string) => void): StudioThreadActions {
  function applyPatch(id: string, patch: StudioThreadPatch) {
    update((state) => {
      const thread = state.threads[id];
      const meta = findMeta(state.projects, id);
      return {
        ...(thread ? { threads: { ...state.threads, [id]: { ...thread, ...patch } } } : {}),
        ...(meta ? { projects: withThreadMeta(state.projects, { ...meta, ...patch }) } : {}),
      };
    });
  }

  async function patchThread(id: string, patch: StudioThreadPatch, undo: StudioThreadPatch, failure: string) {
    applyPatch(id, patch);
    try { await updateStudioThread(id, patch); }
    catch (cause) {
      applyPatch(id, undo);
      toast.error(errorMessage(cause, failure));
    }
  }

  function markRead(id: string) {
    if (!findMeta(read().projects, id)?.unread) return;
    void patchThread(id, { unread: false }, { unread: true }, "Der Chat konnte nicht als gelesen markiert werden.");
  }

  return {
    loadProjects: async () => {
      update({ projectsStatus: "loading", projectsError: null });
      try {
        const projects = await loadStudioProjects();
        update((state) => ({
          projects: Object.values(state.threads).reduce((all, thread) => findMeta(all, thread.id) ? withThreadMeta(all, metaOf(thread)) : all, projects),
          projectsStatus: "ready",
        }));
      } catch (cause) {
        update({ projectsStatus: "failed", projectsError: errorMessage(cause, "Die Chats konnten nicht geladen werden.") });
      }
    },
    openThread: async (id) => {
      update((state) => ({ activeThreadId: id, newThreadProject: null, loadError: null, draft: state.drafts[id] ?? EMPTY_DRAFT }));
      markRead(id);
      if (read().threads[id]) return;
      try {
        const loaded = recoveredThread(await loadStudioThread(id));
        const problem = interruption(loaded);
        update((state) => state.threads[id] ? {} : {
          ...withThread(state, { ...loaded, unread: false }),
          problems: problem ? { ...state.problems, [id]: problem } : state.problems,
          pausedThreadIds: loaded.queue.length ? [...state.pausedThreadIds, id] : state.pausedThreadIds,
        });
      } catch (cause) {
        update((state) => state.activeThreadId === id ? { loadError: errorMessage(cause, "Der Chat konnte nicht geladen werden.") } : {});
      }
    },
    newThread: (project = null) => update((state) => ({ activeThreadId: null, newThreadProject: project, loadError: null, draft: state.drafts[draftKey(null)] ?? EMPTY_DRAFT })),
    renameThread: async (id, title) => {
      const previous = findMeta(read().projects, id)?.title;
      const next = title.trim();
      if (!next || previous === undefined || next === previous) return;
      await patchThread(id, { title: next }, { title: previous }, "Der Chat konnte nicht umbenannt werden.");
    },
    archiveThread: (id, archived) => patchThread(id, { archived }, { archived: !archived }, "Der Chat konnte nicht archiviert werden."),
    deleteThread: async (id) => {
      const project = findMeta(read().projects, id)?.project ?? null;
      abandon(id);
      try { await deleteStudioThread(id); }
      catch (cause) {
        toast.error(errorMessage(cause, "Der Chat konnte nicht gelöscht werden."));
        return;
      }
      update((state) => ({
        projects: withoutThread(state.projects, id),
        threads: without(state.threads, id), drafts: without(state.drafts, id), problems: without(state.problems, id),
        line: state.line.filter((thread) => thread !== id), pausedThreadIds: state.pausedThreadIds.filter((thread) => thread !== id),
      }));
      if (read().activeThreadId === id) read().newThread(project);
    },
  };
}
