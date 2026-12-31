import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioRead, StudioUpdate } from "../types/studio-state";
import type { StudioThread, StudioThreadMeta } from "../types/studio-thread";
import { deleteStudioThread, saveStudioThread } from "./studio-client";
import { childrenOf, findMeta, withoutThread, withThreadMeta } from "./studio-lists";
import { threadToSave } from "./studio-partial";
import { recoveredThread } from "./studio-recovery";
import { isShown, without, withThread } from "./studio-state";

const UNDO_MS = 8_000;
const NOT_DELETED = "Der Chat konnte nicht gelöscht werden.";

export function createRemoval(update: StudioUpdate, read: StudioRead, abandon: (thread: string) => Promise<void>, leave: (thread: string, project: string | null) => void, reload: () => Promise<void>) {
  const hidden = new Set<string>();

  function family(ids: string[]) {
    const { projects } = read();
    return [...new Set(ids.flatMap((id) => [...childrenOf(projects, id).map((child) => child.id), id]))].flatMap((id) => findMeta(projects, id) ?? []);
  }

  function hide(metas: StudioThreadMeta[]) {
    for (const { id } of metas) hidden.add(id);
    update((state) => metas.reduce((next, { id }) => ({
      ...next, projects: withoutThread(next.projects, id), threads: without(next.threads, id), drafts: without(next.drafts, id), problems: without(next.problems, id),
    }), state));
    for (const { id, project } of metas) if (isShown(read(), id)) leave(id, project);
  }

  function bringBack(metas: StudioThreadMeta[], threads: StudioThread[], drafts: ReturnType<StudioRead>["drafts"]) {
    for (const { id } of metas) hidden.delete(id);
    update((state) => {
      const listed = { ...state, projects: metas.reduce(withThreadMeta, state.projects) };
      const loaded = threads.reduce((next, thread) => ({ ...next, ...withThread(next, recoveredThread(thread)) }), listed);
      return { ...loaded, drafts: { ...loaded.drafts, ...Object.fromEntries(metas.flatMap(({ id }) => drafts[id] ? [[id, drafts[id]]] : [])) } };
    });
    for (const thread of threads) saveStudioThread(recoveredThread(thread)).catch((cause: unknown) => console.error("Ein Chat konnte nicht gespeichert werden.", cause));
  }

  async function remove(metas: StudioThreadMeta[], stopped: Promise<unknown>) {
    await stopped;
    try { for (const { id } of metas) await deleteStudioThread(id); }
    catch (cause) {
      for (const { id } of metas) hidden.delete(id);
      toast.error(errorMessage(cause, NOT_DELETED));
      await reload();
      return;
    }
    for (const { id } of metas) hidden.delete(id);
  }

  return {
    isHidden: (id: string) => hidden.has(id),
    remove: (ids: string[]) => {
      const metas = family(ids);
      if (!metas.length) return;
      const { drafts } = read();
      const threads = metas.flatMap(({ id }) => threadToSave(read(), id) ?? []);
      const stopped = Promise.all(metas.map(({ id }) => abandon(id)));
      hide(metas);
      let decided = false;
      const once = (work: () => void) => () => {
        if (decided) return;
        decided = true;
        work();
      };
      const removeForGood = once(() => void remove(metas, stopped));
      const count = metas.filter((meta) => !metas.some((other) => other.id === meta.parent?.thread)).length;
      toast.success(count === 1 ? "Chat gelöscht. Projekt und Medien bleiben." : `${count} Chats gelöscht. Projekte und Medien bleiben.`, {
        id: `studio-deleted-${crypto.randomUUID()}`, duration: UNDO_MS, onAutoClose: removeForGood, onDismiss: removeForGood,
        action: { label: "Rückgängig", onClick: once(() => void stopped.then(() => bringBack(metas, threads, drafts))) },
      });
    },
  };
}
