import { useId, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { samePath } from "../lib/studio-lists";
import { useStudioStore } from "../lib/studio-store";
import { useNow } from "./hooks/use-now";
import { useRowDrag } from "./hooks/use-row-drag";
import { useThreadActions } from "./hooks/use-thread-actions";
import { useThreadSelection } from "./hooks/use-thread-selection";
import { useThreadTree } from "./hooks/use-thread-tree";
import { movedBeside, movedBy } from "./lib/moved-row";
import { useStudioLayoutStore } from "./lib/studio-layout-store";
import { useThreadListStore } from "./lib/thread-list-store";
import { threadState } from "./lib/thread-state";
import { StudioArchiveRow } from "./StudioArchiveRow";
import { StudioFoundRow } from "./StudioFoundRow";
import { StudioProjectRow } from "./StudioProjectRow";
import { StudioThreadRow } from "./StudioThreadRow";
import type { FoundRow, SidebarRow, StudioThreadListProps, ThreadRow } from "./types/studio-sidebar";

export function StudioThreadList({ rows, query, onOpenThread, onNewThread, onOpenBeside, onToggleProject, onToggleArchive, onToggleAgents }: StudioThreadListProps) {
  const tree = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const now = useNow();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const activeThreadId = useStudioStore((state) => state.activeThreadId);
  const besideId = useStudioStore((state) => state.beside?.thread ?? null);
  const newThreadProject = useStudioStore((state) => state.newThreadProject);
  const activity = useStudioStore(useShallow(({ runningThreadIds, waitingThreadIds, failedThreadIds, interruptedThreadIds, queuedThreadIds }) => ({ runningThreadIds, waitingThreadIds, failedThreadIds, interruptedThreadIds, queuedThreadIds })));
  const { renameThread, orderPinned } = useStudioStore.getState();
  const selection = useThreadSelection(rows, activeThreadId);
  const chosen = [...selection.chosen];
  const rowId = (id: string) => `${prefix}${id}`;
  const focusTree = () => { if (!tree.current?.contains(document.activeElement)) tree.current?.focus(); };
  const toggle = (row: SidebarRow) => {
    if (row.kind === "project") onToggleProject(row.id, !row.open);
    else if (row.kind === "archive") onToggleArchive();
    else if (row.kind === "thread") onToggleAgents(row.id, !row.open);
  };
  const leave = (ids: string[]) => {
    const gone = new Set(ids);
    const stays = (row: SidebarRow) => row.kind === "thread" && !gone.has(row.id) && !(row.parent && gone.has(row.parent));
    const last = rows.findLastIndex((row) => gone.has(row.id));
    const next = rows.slice(last + 1).find(stays) ?? rows.slice(0, Math.max(last, 0)).findLast(stays);
    selection.clear();
    if (next) moveTo(next.id);
  };
  const actions = useThreadActions({ onNewThread, onOpenBeside }, { rename: (id) => { setMenu(null); setRenaming(id); }, leave });
  const open = (row: ThreadRow | FoundRow) => {
    selection.clear();
    if (row.kind === "found") useStudioLayoutStore.setState({ jump: { thread: row.thread.id, position: row.position } });
    void onOpenThread(row.thread.id);
  };
  const orderOf = (kind: SidebarRow) => rows.flatMap((row) => kind.kind === "project" ? row.kind === "project" ? [row.id] : row.kind === "thread" && row.level === 1 && !row.thread.pinned && row.project ? [`project:${row.project.path ?? ""}`] : [] : row.kind === "thread" && row.level === 1 && row.thread.pinned && !row.thread.archived ? [row.id] : []);
  const reorder = (row: SidebarRow | undefined, change: (ids: string[]) => string[]) => {
    if (row?.kind === "project") useThreadListStore.getState().orderProjects(change(orderOf(row)));
    else if (row?.kind === "thread" && row.thread.pinned && row.level === 1) void orderPinned(change(orderOf(row)));
  };
  const { drag, handlers } = useRowDrag({ onDrop: (id, target, after) => reorder(rows.find((row) => row.id === id), (ids) => movedBeside(ids, id, target, after)) });
  const { cursorId, moveTo, onKeyDown, windowed, virtualizer } = useThreadTree({
    rows, query, tree, activeThreadId, rowId, selection, onToggle: toggle, onOpen: open, onRename: setRenaming, onMenu: setMenu,
    onDelete: (id) => actions.remove(chosen.length ? chosen : [id]), onMove: (row, by) => reorder(row, (ids) => movedBy(ids, row.id, by)),
  });
  const closeMenu = () => { if (renaming === null) focusTree(); };
  const renderRow = (row: SidebarRow) => {
    const frame = { id: rowId(row.id), cursor: row.id === cursorId, onFocusRow: () => { moveTo(row.id); } };
    const menuFrame = { menuOpen: menu === row.id, onMenu: (shown: boolean) => setMenu(shown ? row.id : null), onMenuClosed: closeMenu };
    if (row.kind === "archive") return <StudioArchiveRow {...frame} row={row} onToggle={() => toggle(row)} />;
    if (row.kind === "found") return <StudioFoundRow {...frame} row={row} query={query} now={now} onOpen={() => open(row)} />;
    if (row.kind === "project") return <StudioProjectRow {...frame} {...menuFrame} row={row} first={orderOf(row).at(0) === row.id} last={orderOf(row).at(-1) === row.id} current={activeThreadId === null && newThreadProject !== null && samePath(row.project.path, newThreadProject)}
      onToggle={() => toggle(row)} onNewThread={() => void onNewThread(row.project.path)} onMove={(by) => reorder(row, (ids) => movedBy(ids, row.id, by))} />;
    const { thread } = row;
    const active = thread.id === activeThreadId;
    return <StudioThreadRow {...frame} {...menuFrame} row={row} now={now} active={active} beside={thread.id === besideId} selected={chosen.length ? selection.chosen.has(thread.id) : active} chosen={chosen} state={threadState(thread, activity)}
      renaming={renaming === thread.id} actions={actions} onToggle={() => toggle(row)}
      onPick={(event) => {
        if (event.ctrlKey || event.metaKey) selection.toggle(thread.id);
        else if (event.shiftKey) selection.extendTo(thread.id);
        else open(row);
      }}
      onRenamed={(title) => { setRenaming(null); tree.current?.focus(); if (title) void renameThread(thread.id, title); }} />;
  };
  const slot = (row: SidebarRow) => ({
    "data-gap": (row.kind === "thread" && row.gap && !row.label) || undefined,
    "data-lifted": drag?.id === row.id || undefined,
    "data-drop": drag?.target === row.id ? drag.after ? "after" : "before" : undefined,
  });
  const caption = (row: SidebarRow) => row.label && <span className="studio-tree-label" aria-hidden="true">{row.label}</span>;
  return <div ref={tree} className="studio-tree" role="tree" aria-label="Projekte und Chats" aria-multiselectable="true" tabIndex={0} aria-activedescendant={cursorId ? rowId(cursorId) : undefined} onKeyDown={onKeyDown} {...handlers}>
    <div role="none" className="studio-tree-rows" style={windowed ? { height: virtualizer.getTotalSize() } : undefined}>
      {windowed
        ? virtualizer.getVirtualItems().map((item) => <div key={item.key} role="none" className="studio-tree-slot" {...slot(rows[item.index])} style={{ transform: `translateY(${item.start}px)` }}>{caption(rows[item.index])}{renderRow(rows[item.index])}</div>)
        : rows.map((row) => <div key={row.id} role="none" {...slot(row)}>{caption(row)}{renderRow(row)}</div>)}
    </div>
  </div>;
}
