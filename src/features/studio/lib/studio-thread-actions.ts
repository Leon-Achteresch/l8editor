import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioData, StudioRead, StudioThreadActions, StudioUpdate } from "../types/studio-state";
import type { StudioThread } from "../types/studio-thread";
import type { StudioThreadPatch } from "../types/studio-thread-patch";
import { loadStudioProjects, loadStudioThread, updateStudioThread } from "./studio-client";
import { EMPTY_DRAFT } from "./studio-drafts";
import { allMetas, findMeta, metaOf, samePath, withThreadMeta } from "./studio-lists";
import { heldAfterFailure, joinedDraft } from "./studio-queue";
import { interruption, recoveredThread } from "./studio-recovery";
import { createRemoval } from "./studio-removal";
import { newDraftKey, withDraft, without, withThread } from "./studio-state";
import { proposedTitle } from "./studio-title";

const RECENT_THREADS = 5;
const NOT_LOADED = "Der Chat konnte nicht geladen werden.";
const NOT_PINNED = "Der Chat konnte nicht angeheftet werden.";
const NOT_MARKED = "Der Chat konnte nicht als gelesen markiert werden.";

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

function swapped(state: StudioData): Partial<StudioData> {
  const { beside, activeThreadId, newThreadProject, drafts } = state;
  if (!beside) return {};
  const key = beside.thread ?? newDraftKey(beside.project);
  return {
    activeThreadId: beside.thread, newThreadProject: beside.thread === null ? beside.project : null, loadError: null, draft: drafts[key] ?? EMPTY_DRAFT,
    beside: { thread: activeThreadId, project: newThreadProject, side: beside.side === "right" ? "left" : "right" },
  };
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
    void patchThread(id, { unread: false }, { unread: true }, NOT_MARKED);
  }

  function newThread(project: string | null = null) {
    update((state) => ({ activeThreadId: null, newThreadProject: project, loadError: null, draft: state.drafts[newDraftKey(project)] ?? EMPTY_DRAFT }));
  }

  async function loadProjects() {
    update({ projectsStatus: "loading", projectsError: null });
    try {
      const projects = (await loadStudioProjects()).map((project) => ({ ...project, threads: project.threads.filter(({ id }) => !removal.isHidden(id)) })).filter(({ threads }) => threads.length > 0);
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
    const recent = allMetas(read().projects).filter((thread) => !thread.archived && !thread.parent && !read().threads[thread.id])
      .toSorted((left, right) => right.updatedAt - left.updatedAt).slice(0, RECENT_THREADS);
    for (const { id } of recent) await readThread(id).catch((cause: unknown) => console.error("Ein Chat konnte nicht gelesen werden.", cause));
  }

  function shownBeside(id: string): Partial<StudioData> {
    const { beside, activeThreadId } = read();
    return beside?.thread === id && activeThreadId !== id ? swapped(read()) : {};
  }

  async function loadShown(id: string) {
    markRead(id);
    if (read().threads[id]) return;
    try { await readThread(id); }
    catch (cause) { update((state) => state.activeThreadId === id ? { loadError: errorMessage(cause, NOT_LOADED) } : {}); }
  }

  async function loaded(id: string): Promise<StudioThread | null> {
    if (!read().threads[id]) await readThread(id).catch((cause: unknown) => { toast.error(errorMessage(cause, NOT_LOADED)); });
    return read().threads[id] ?? null;
  }

  const removal = createRemoval(update, read, abandon, (id, project) => {
    const { activeThreadId, beside } = read();
    if (beside?.thread === id) update({ beside: null });
    else if (activeThreadId === id && beside) update((state) => ({ ...swapped(state), beside: null }));
    else if (activeThreadId === id) newThread(project);
  }, () => loadProjects());

  return {
    loadProjects: () => loadProjects().then(() => { void readRecentThreads(); }),
    openThread: async (id) => {
      const swap = shownBeside(id);
      update((state) => ({ activeThreadId: id, newThreadProject: null, loadError: null, draft: state.drafts[id] ?? EMPTY_DRAFT, ...swap }));
      await loadShown(id);
    },
    newThread,
    setWatching: (watching) => {
      update({ watching });
      const { activeThreadId, beside } = read();
      if (watching) for (const id of [activeThreadId, beside?.thread ?? null]) if (id !== null) markRead(id);
    },
    renameThread: async (id, title) => {
      const previous = findMeta(read().projects, id)?.title;
      const next = title.trim();
      if (!next || previous === undefined || next === previous) return;
      await patchThread(id, { title: next }, { title: previous }, "Der Chat konnte nicht umbenannt werden.");
    },
    archiveThread: async (id, archived) => { await patchThread(id, { archived }, { archived: !archived }, "Der Chat konnte nicht archiviert werden."); },
    moveProject: async (from, to) => {
      const chats = allMetas(read().projects).filter((thread) => samePath(thread.project, from));
      const moved = await Promise.all(chats.map(({ id, project }) => patchThread(id, { project: to }, { project }, "Die Projektdatei konnte nicht zugeordnet werden.")));
      update((state) => chats.filter((_, index) => moved[index]).reduce((next, { id }) => ({ ...next, ...foundAgain(next, id) }), state));
      if (moved.every(Boolean)) update((state) => withMovedDraft(state, from, to));
    },
    markThread: async (id, unread) => { await patchThread(id, { unread }, { unread: !unread }, NOT_MARKED); },
    pinThread: async (id, pinned) => {
      const meta = findMeta(read().projects, id);
      if (!meta) return;
      const orders = allMetas(read().projects).flatMap((thread) => thread.pinned && thread.order !== null ? [thread.order] : []);
      await patchThread(id, { pinned, order: pinned ? Math.min(0, ...orders) - 1 : null }, { pinned: meta.pinned, order: meta.order }, NOT_PINNED);
    },
    orderPinned: async (ids) => {
      const moved = ids.flatMap((id, order) => { const meta = findMeta(read().projects, id); return meta && meta.order !== order ? [{ meta, order }] : []; });
      await Promise.all(moved.map(({ meta, order }) => patchThread(meta.id, { order }, { order: meta.order }, "Die Reihenfolge konnte nicht gespeichert werden.")));
    },
    readThread: loaded,
    suggestTitle: async (id) => {
      const thread = await loaded(id);
      const title = thread && proposedTitle(thread);
      if (!title) return;
      if (title === thread.title) { toast.info("Der Titel passt schon."); return; }
      await patchThread(id, { title }, { title: thread.title }, "Der Chat konnte nicht umbenannt werden.");
    },
    deleteThreads: removal.remove,
    openBeside: async (id) => {
      if (read().activeThreadId === id) return;
      update(({ beside }) => ({ beside: { thread: id, project: null, side: beside?.side ?? "right" } }));
      await loadShown(id);
    },
    focusBeside: () => {
      if (!read().beside) return;
      update(swapped);
      const { activeThreadId } = read();
      if (activeThreadId !== null) void loadShown(activeThreadId);
    },
    closeBeside: () => update({ beside: null }),
  };
}
