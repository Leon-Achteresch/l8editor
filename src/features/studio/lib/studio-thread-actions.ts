import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioData, StudioRead, StudioThreadActions, StudioUpdate } from "../types/studio-state";
import type { StudioThreadPatch } from "../types/studio-thread-patch";
import { deleteStudioThread, loadStudioProjects, loadStudioThread, updateStudioThread } from "./studio-client";
import { EMPTY_DRAFT } from "./studio-drafts";
import { findMeta, metaOf, samePath, withoutThread, withThreadMeta } from "./studio-lists";
import { heldAfterFailure, joinedDraft } from "./studio-queue";
import { interruption, recoveredThread } from "./studio-recovery";
import { newDraftKey, withDraft, without, withThread } from "./studio-state";

const RECENT_THREADS = 5;

function foundAgain(state: StudioData, id: string): Partial<StudioData> {
  const thread = state.threads[id];
  if (!thread || state.problems[id]?.kind !== "missing") return {};
  return { ...withThread(state, { ...thread, queue: heldAfterFailure(thread.queue) }), problems: without(state.problems, id) };
}

function withMovedDraft(state: StudioData, from: string, to: string): Partial<StudioData> {
  const [old, next] = [newDraftKey(from), newDraftKey(to)];
  const draft = state.drafts[old];
  const shown = { ...state, newThreadProject: samePath(state.newThreadProject, from) ? to : state.newThreadProject };
  if (!draft || old === next) return { newThreadProject: shown.newThreadProject };
  const moved = withDraft(shown, next, joinedDraft(draft, state.drafts[next] ?? EMPTY_DRAFT));
  return { newThreadProject: shown.newThreadProject, draft: moved.draft, drafts: without(moved.drafts, old) };
}

export function createThreadActions(update: StudioUpdate, read: StudioRead, abandon: (thread: string) => Promise<void>): StudioThreadActions {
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
    try { await updateStudioThread(id, patch); return true; }
    catch (cause) {
      applyPatch(id, undo);
      toast.error(errorMessage(cause, failure));
      return false;
    }
  }

  function markRead(id: string) {
    if (!findMeta(read().projects, id)?.unread) return;
    void patchThread(id, { unread: false }, { unread: true }, "Der Chat konnte nicht als gelesen markiert werden.");
  }

  function newThread(project: string | null = null) {
    update((state) => ({ activeThreadId: null, newThreadProject: project, loadError: null, draft: state.drafts[newDraftKey(project)] ?? EMPTY_DRAFT }));
  }

  async function loadProjects() {
    update({ projectsStatus: "loading", projectsError: null });
    try {
      const projects = await loadStudioProjects();
      update((state) => ({
        projects: Object.values(state.threads).reduce((all, thread) => withThreadMeta(all, metaOf(thread)), projects),
        projectsStatus: "ready",
      }));
    } catch (cause) {
      update({ projectsStatus: "failed", projectsError: errorMessage(cause, "Die Chats konnten nicht geladen werden.") });
    }
  }

  async function readThread(id: string) {
    const stored = await loadStudioThread(id);
    const problem = interruption(stored);
    update((state) => {
      const known = findMeta(state.projects, id);
      if (state.threads[id] || (state.activeThreadId !== id && !known)) return {};
      const { title, archived, unread } = known ?? { ...stored, unread: false };
      return {
        ...withThread(state, { ...recoveredThread(stored), title, archived, unread }),
        problems: problem ? { ...state.problems, [id]: problem } : state.problems,
      };
    });
  }

  async function readRecentThreads() {
    const recent = read().projects.flatMap((project) => project.threads).filter((thread) => !thread.archived && !read().threads[thread.id])
      .toSorted((left, right) => right.updatedAt - left.updatedAt).slice(0, RECENT_THREADS);
    for (const { id } of recent) await readThread(id).catch((cause: unknown) => console.error("Ein Chat konnte nicht gelesen werden.", cause));
  }

  return {
    loadProjects: () => loadProjects().then(() => { void readRecentThreads(); }),
    openThread: async (id) => {
      update((state) => ({ activeThreadId: id, newThreadProject: null, loadError: null, draft: state.drafts[id] ?? EMPTY_DRAFT }));
      markRead(id);
      if (read().threads[id]) return;
      try { await readThread(id); }
      catch (cause) {
        update((state) => state.activeThreadId === id ? { loadError: errorMessage(cause, "Der Chat konnte nicht geladen werden.") } : {});
      }
    },
    newThread,
    setWatching: (watching) => {
      update({ watching });
      const { activeThreadId } = read();
      if (watching && activeThreadId !== null) markRead(activeThreadId);
    },
    renameThread: async (id, title) => {
      const previous = findMeta(read().projects, id)?.title;
      const next = title.trim();
      if (!next || previous === undefined || next === previous) return;
      await patchThread(id, { title: next }, { title: previous }, "Der Chat konnte nicht umbenannt werden.");
    },
    archiveThread: async (id, archived) => { await patchThread(id, { archived }, { archived: !archived }, "Der Chat konnte nicht archiviert werden."); },
    moveProject: async (from, to) => {
      const chats = read().projects.flatMap((project) => project.threads).filter((thread) => samePath(thread.project, from));
      const moved = await Promise.all(chats.map(({ id, project }) => patchThread(id, { project: to }, { project }, "Die Projektdatei konnte nicht zugeordnet werden.")));
      update((state) => chats.filter((_, index) => moved[index]).reduce((next, { id }) => ({ ...next, ...foundAgain(next, id) }), state));
      if (moved.every(Boolean)) update((state) => withMovedDraft(state, from, to));
    },
    deleteThread: async (id) => {
      const project = findMeta(read().projects, id)?.project ?? null;
      const abandoned = abandon(id);
      update((state) => ({
        projects: withoutThread(state.projects, id),
        threads: without(state.threads, id), drafts: without(state.drafts, id), problems: without(state.problems, id),
      }));
      if (read().activeThreadId === id) newThread(project);
      await abandoned;
      try { await deleteStudioThread(id); }
      catch (cause) {
        toast.error(errorMessage(cause, "Der Chat konnte nicht gelöscht werden."));
        await loadProjects();
      }
    },
  };
}
