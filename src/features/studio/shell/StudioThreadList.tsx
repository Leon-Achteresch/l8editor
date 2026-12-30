import { useId, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { findMeta, samePath } from "../lib/studio-lists";
import { useStudioStore } from "../lib/studio-store";
import type { StudioThreadMeta } from "../types/studio-thread";
import { useNow } from "./hooks/use-now";
import { useThreadTree } from "./hooks/use-thread-tree";
import { threadState } from "./lib/thread-state";
import { StudioArchiveRow } from "./StudioArchiveRow";
import { StudioDeleteDialog } from "./StudioDeleteDialog";
import { StudioProjectRow } from "./StudioProjectRow";
import { StudioThreadRow } from "./StudioThreadRow";
import type { SidebarRow, StudioThreadListProps } from "./types/studio-sidebar";

const ARCHIVED_TOAST = "studio-thread-archived";
const hasGap = (row: SidebarRow) => (row.kind === "thread" && row.gap) || undefined;

export function StudioThreadList({ rows, query, onOpenThread, onNewThread, onToggleProject, onToggleArchive }: StudioThreadListProps) {
  const tree = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const now = useNow();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<StudioThreadMeta | null>(null);
  const activeThreadId = useStudioStore((state) => state.activeThreadId);
  const newThreadProject = useStudioStore((state) => state.newThreadProject);
  const runningThreadId = useStudioStore((state) => state.runningThreadId);
  const waitingThreadIds = useStudioStore((state) => state.waitingThreadIds);
  const failedThreadIds = useStudioStore((state) => state.failedThreadIds);
  const interruptedThreadIds = useStudioStore((state) => state.interruptedThreadIds);
  const queuedThreadIds = useStudioStore((state) => state.queuedThreadIds);
  const { renameThread, archiveThread, deleteThread } = useStudioStore.getState();
  const rowId = (id: string) => `${prefix}${id}`;
  const focusTree = () => { if (!tree.current?.contains(document.activeElement)) tree.current?.focus(); };
  const toggle = (row: SidebarRow) => {
    if (row.kind === "project") onToggleProject(row.id, !row.open);
    else if (row.kind === "archive") onToggleArchive();
  };
  const askDelete = (id: string) => setDeleting(findMeta(useStudioStore.getState().projects, id) ?? null);
  const leaveRow = (id: string) => {
    const index = rows.findIndex((row) => row.id === id);
    const next = rows.at(index + 1)?.kind === "thread" ? rows[index + 1] : rows.at(index - 1);
    if (index > 0 && next) moveTo(next.id);
  };
  const archive = async (id: string, archived: boolean) => {
    leaveRow(id);
    await archiveThread(id, archived);
    if (!archived || !findMeta(useStudioStore.getState().projects, id)?.archived) return;
    toast.success("Chat archiviert.", { id: ARCHIVED_TOAST, action: { label: "Rückgängig", onClick: () => void archiveThread(id, false) } });
  };
  const { cursorId, moveTo, onKeyDown, windowed, virtualizer } = useThreadTree({
    rows, query, tree, activeThreadId, rowId, onToggle: toggle, onOpen: (id) => void onOpenThread(id), onRename: setRenaming, onDelete: askDelete, onMenu: setMenu,
  });
  const renderRow = (row: SidebarRow) => {
    const frame = { id: rowId(row.id), cursor: row.id === cursorId, onFocusRow: () => { moveTo(row.id); } };
    if (row.kind === "archive") return <StudioArchiveRow {...frame} row={row} onToggle={() => toggle(row)} />;
    if (row.kind === "project") return <StudioProjectRow {...frame} row={row} current={activeThreadId === null && newThreadProject !== null && samePath(row.project.path, newThreadProject)}
      onToggle={() => toggle(row)} onNewThread={() => void onNewThread(row.project.path)} />;
    const { thread } = row;
    return <StudioThreadRow {...frame} row={row} now={now} active={thread.id === activeThreadId} state={threadState(thread, { runningThreadId, waitingThreadIds, failedThreadIds, interruptedThreadIds, queuedThreadIds })}
      menuOpen={menu === thread.id} renaming={renaming === thread.id} onOpen={() => void onOpenThread(thread.id)} onMenu={(open) => setMenu(open ? thread.id : null)}
      onMenuClosed={() => { if (renaming === null) focusTree(); }} onRename={() => { setMenu(null); setRenaming(thread.id); }}
      onRenamed={(title) => { setRenaming(null); tree.current?.focus(); if (title) void renameThread(thread.id, title); }}
      onArchive={() => void archive(thread.id, !thread.archived)} onDelete={() => setDeleting(thread)} onNewThread={() => void onNewThread(thread.project)} />;
  };
  return <>
    <div ref={tree} className="studio-tree" role="tree" aria-label="Projekte und Chats" tabIndex={0} aria-activedescendant={cursorId ? rowId(cursorId) : undefined} onKeyDown={onKeyDown}>
      <div role="none" className="studio-tree-rows" style={windowed ? { height: virtualizer.getTotalSize() } : undefined}>
        {windowed
          ? virtualizer.getVirtualItems().map((item) => <div key={item.key} role="none" className="studio-tree-slot" data-gap={hasGap(rows[item.index])} style={{ transform: `translateY(${item.start}px)` }}>{renderRow(rows[item.index])}</div>)
          : rows.map((row) => <div key={row.id} role="none" data-gap={hasGap(row)}>{renderRow(row)}</div>)}
      </div>
    </div>
    <StudioDeleteDialog thread={deleting} onClose={() => setDeleting(null)} onClosed={focusTree} onDelete={(id) => { leaveRow(id); void deleteThread(id); }} />
  </>;
}
