import { useRef } from "react";
import type { PointerEvent } from "react";

export function useQueueDrag(onMove: (id: string, by: number) => void) {
  const list = useRef<HTMLOListElement>(null);
  const grabbed = useRef<string | null>(null);

  function onPointerMove(event: PointerEvent) {
    if (!grabbed.current || !list.current) return;
    const rows = [...list.current.children];
    const from = rows.findIndex((row) => row.getAttribute("data-message") === grabbed.current);
    const to = rows.findIndex((row) => { const { top, bottom } = row.getBoundingClientRect(); return event.clientY >= top && event.clientY < bottom; });
    if (from >= 0 && to >= 0 && from !== to) onMove(grabbed.current, to - from);
  }

  function grab(id: string) {
    grabbed.current = id;
    window.addEventListener("pointerup", () => { grabbed.current = null; }, { once: true });
  }

  return { list, grab, onPointerMove };
}
