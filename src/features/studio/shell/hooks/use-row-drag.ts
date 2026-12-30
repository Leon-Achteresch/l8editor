import { useEffect, useRef, useState } from "react";
import type { RowDrag, RowDragHandlers, RowDragOptions } from "../types/studio-sidebar";

const START_PX = 5;
const ROW = "[data-row]";
const group = (row: Element | null | undefined) => row?.getAttribute("data-drag") ?? null;

export function useRowDrag({ onDrop }: RowDragOptions): { drag: RowDrag | null; handlers: RowDragHandlers } {
  const [drag, setDrag] = useState<RowDrag | null>(null);
  const latest = useRef<RowDrag | null>(null);
  const dropped = useRef(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const show = (next: RowDrag | null) => { latest.current = next; setDrag(next); };

  function follow(row: HTMLElement, startY: number) {
    const id = row.dataset.row ?? "";
    const onMove = (event: PointerEvent) => {
      if (!latest.current && Math.abs(event.clientY - startY) < START_PX) return;
      const over = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(ROW);
      const target = over && group(over) === group(row) && over.dataset.row !== id ? over : null;
      const box = target?.getBoundingClientRect();
      show({ id, target: target?.dataset.row ?? null, after: box !== undefined && event.clientY > box.top + box.height / 2 });
    };
    const end = (commit: boolean) => {
      stop.current?.();
      const last = latest.current;
      show(null);
      if (!last) return;
      dropped.current = true;
      setTimeout(() => { dropped.current = false; }, 0);
      if (commit && last.target !== null) onDrop(last.id, last.target, last.after);
    };
    const onUp = () => end(true);
    const onCancel = () => end(false);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && latest.current) { event.preventDefault(); end(false); } };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    stop.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      stop.current = null;
    };
  }

  return {
    drag,
    handlers: {
      onPointerDown: ({ button, target, clientY }) => {
        const row = target instanceof Element && !target.closest("button, input") ? target.closest<HTMLElement>(ROW) : null;
        if (button === 0 && row && group(row) !== null) follow(row, clientY);
      },
      onClickCapture: (event) => { if (dropped.current) { event.preventDefault(); event.stopPropagation(); } },
    },
  };
}
