import { openExport } from "@/editor/lib/open-export";
import { toast } from "@/lib/toast";
import { findMeta } from "../../lib/studio-lists";
import { useStudioStore } from "../../lib/studio-store";
import { threadText } from "../lib/thread-text";
import type { StudioSidebarProps, ThreadActions } from "../types/studio-sidebar";

const ARCHIVED_TOAST = "studio-thread-archived";

async function copyTalk(id: string) {
  const thread = await useStudioStore.getState().readThread(id);
  if (!thread) return;
  try { await navigator.clipboard.writeText(threadText(thread)); toast.success("Verlauf kopiert."); }
  catch (cause) { console.error("Der Verlauf konnte nicht kopiert werden.", cause); toast.error("Der Verlauf konnte nicht kopiert werden."); }
}

async function archiveAll(ids: string[], archived: boolean) {
  const { archiveThread } = useStudioStore.getState();
  await Promise.all(ids.map((id) => archiveThread(id, archived)));
  const done = ids.filter((id) => findMeta(useStudioStore.getState().projects, id)?.archived === true);
  if (!archived || !done.length) return;
  toast.success(done.length === 1 ? "Chat archiviert." : `${done.length} Chats archiviert.`, { id: ARCHIVED_TOAST, action: { label: "Rückgängig", onClick: () => { for (const id of done) void archiveThread(id, false); } } });
}

export function useThreadActions({ onNewThread, onOpenBeside }: Pick<StudioSidebarProps, "onNewThread" | "onOpenBeside">, { rename, leave }: { rename: (id: string) => void; leave: (ids: string[]) => void }): ThreadActions {
  const { pinThread, markThread, deleteThreads, suggestTitle, forkThread, stopThread } = useStudioStore.getState();
  return {
    rename,
    openBeside: (id) => void onOpenBeside(id),
    newThread: (project) => void onNewThread(project),
    pin: (ids, pinned) => { void ids.toReversed().reduce((earlier, id) => earlier.then(() => pinThread(id, pinned)), Promise.resolve()); },
    mark: (ids, unread) => { for (const id of ids) void markThread(id, unread); },
    archive: (ids, archived) => { leave(ids); void archiveAll(ids, archived); },
    remove: (ids) => { leave(ids); deleteThreads(ids); },
    suggestTitle: (id) => void suggestTitle(id),
    fork: (id) => void forkThread(id),
    copy: (id) => void copyTalk(id),
    showFolder: (path) => void openExport(path, true),
    stop: (id) => void stopThread(id),
  };
}
