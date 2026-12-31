import { useEffect, useEffectEvent, useRef } from "react";
import { useRowCursor } from "@/hooks/use-row-cursor";
import type { ThreadTreeOptions, TreeKeyDown } from "../types/studio-sidebar";
import { useThreadWindow } from "./use-thread-window";

export function useThreadTree({ rows, query, tree, activeThreadId, rowId, selection, onOpen, onToggle, onRename, onDelete, onMenu, onMove }: ThreadTreeOptions) {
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
    return next;
  };
  const foldable = row && row.kind !== "found" && (row.kind !== "thread" || row.agents > 0) ? row : null;
  const expand = () => {
    if (foldable?.open) step(1);
    else if (foldable) onToggle(foldable);
  };
  const collapse = () => {
    if (foldable?.open) onToggle(foldable);
    else if (row?.kind === "thread" && row.parent) goTo(row.parent);
  };
  const activate = () => {
    if (!row) return;
    if (row.kind === "thread" || row.kind === "found") onOpen(row);
    else onToggle(row);
  };
  const onThread = (run: (id: string) => void) => { if (row?.kind === "thread") run(row.id); };
  const extend = (direction: 1 | -1) => {
    if (row?.kind === "thread" && !selection.chosen.size) selection.toggle(row.id);
    const next = step(direction);
    if (next?.kind === "thread") selection.extendTo(next.id);
  };
  const plain: Record<string, (() => void) | undefined> = {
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
    ContextMenu: () => { if (row?.kind === "thread" || row?.kind === "project") onMenu(row.id); },
    Escape: selection.chosen.size ? selection.clear : undefined,
  };
  const shifted: typeof plain = { ArrowDown: () => extend(1), ArrowUp: () => extend(-1), F10: plain.ContextMenu };
  const controlled: typeof plain = { a: selection.chooseAll, " ": () => onThread(selection.toggle) };
  const lifted: typeof plain = { ArrowDown: () => { if (row) onMove(row, 1); }, ArrowUp: () => { if (row) onMove(row, -1); } };
  const onKeyDown: TreeKeyDown = (event) => {
    if (event.target !== event.currentTarget) return;
    const { altKey, shiftKey } = event;
    const control = event.ctrlKey || event.metaKey;
    const keys = altKey ? shiftKey && !control ? lifted : null : control ? shiftKey ? null : controlled : shiftKey ? shifted : plain;
    const run = keys?.[event.key];
    if (!run) return;
    event.preventDefault();
    if (altKey) event.stopPropagation();
    run();
  };
  return { cursorId: row?.id ?? null, moveTo, onKeyDown, windowed, virtualizer };
}
