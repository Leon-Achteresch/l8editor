import { useEffect, useEffectEvent, useRef } from "react";
import type { KeyboardEvent } from "react";
import { useRowCursor } from "@/hooks/use-row-cursor";
import type { ThreadTreeOptions } from "../types/studio-sidebar";
import { useThreadWindow } from "./use-thread-window";

export function useThreadTree({ rows, query, tree, activeThreadId, rowId, onOpen, onToggle, onRename, onDelete, onMenu }: ThreadTreeOptions) {
  const { activeIndex, moveTo, moveActive } = useRowCursor(rows, query);
  const { windowed, virtualizer } = useThreadWindow(rows, activeIndex, tree);
  const row = rows.at(activeIndex);
  const reveal = (id: string) => {
    const index = rows.findIndex((candidate) => candidate.id === id);
    if (index < 0) return;
    if (windowed) virtualizer.scrollToIndex(index, { align: "auto" });
    else document.getElementById(rowId(id))?.scrollIntoView({ block: "nearest" });
  };
  const goTo = (id: string) => { moveTo(id); reveal(id); };
  const listed = rows.some(({ id }) => id === activeThreadId);
  const revealed = useRef<string | null>(null);
  const showActive = useEffectEvent(() => {
    if (!activeThreadId || !listed || revealed.current === activeThreadId) return;
    revealed.current = activeThreadId;
    goTo(activeThreadId);
  });
  useEffect(() => { showActive(); }, [activeThreadId, listed]);
  const step = (direction: 1 | -1) => {
    moveActive(direction);
    const next = rows.at(Math.min(Math.max(activeIndex + direction, 0), rows.length - 1));
    if (next) reveal(next.id);
  };
  const expand = () => {
    if (!row || row.kind === "thread") return;
    if (row.open) step(1);
    else onToggle(row);
  };
  const collapse = () => {
    if (row?.kind === "thread") { if (row.parent) goTo(row.parent); }
    else if (row?.open) onToggle(row);
  };
  const activate = () => {
    if (!row) return;
    if (row.kind === "thread") onOpen(row.id);
    else onToggle(row);
  };
  const onThread = (run: (id: string) => void) => { if (row?.kind === "thread") run(row.id); };
  const keys: Record<string, (() => void) | undefined> = {
    ArrowDown: () => step(1),
    ArrowUp: () => step(-1),
    ArrowRight: expand,
    ArrowLeft: collapse,
    Home: () => { if (rows[0]) goTo(rows[0].id); },
    End: () => { const last = rows.at(-1); if (last) goTo(last.id); },
    Enter: activate,
    " ": activate,
    F2: () => onThread(onRename),
    Delete: () => onThread(onDelete),
    ContextMenu: () => onThread(onMenu),
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const run = event.shiftKey && event.key === "F10" ? keys.ContextMenu : keys[event.key];
    if (!run) return;
    event.preventDefault();
    run();
  };
  return { cursorId: row?.id ?? null, moveTo, onKeyDown, windowed, virtualizer };
}
