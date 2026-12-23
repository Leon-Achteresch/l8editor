import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { libraryDrop } from "../lib/library-drop-target";
import type { LibraryEntry } from "../types/effect-library";
import type { LibraryDrag, LibraryDragOptions } from "../types/library-drag";

const DRAG_THRESHOLD = 6;

export function useLibraryDrag(options: LibraryDragOptions) {
  const latest = useRef(options);
  useEffect(() => { latest.current = options; });
  const [drag, setDrag] = useState<LibraryDrag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const begin = useCallback((entry: LibraryEntry, event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || event.pointerType === "touch" || entry.error) return;
    stop.current?.();
    const origin = { x: event.clientX, y: event.clientY };
    let current: LibraryDrag | null = null;
    const locate = (x: number, y: number): LibraryDrag | null => {
      const { stage } = latest.current;
      return stage && { entry, x, y, ...libraryDrop(entry, x, y, stage) };
    };
    const move = (moved: PointerEvent) => {
      if (!current) {
        if (Math.hypot(moved.clientX - origin.x, moved.clientY - origin.y) < DRAG_THRESHOLD || !latest.current.stage) return;
        latest.current.onStart(entry);
      }
      current = locate(moved.clientX, moved.clientY);
      setDrag(current);
    };
    const swallowClick = (clicked: MouseEvent) => { clicked.stopPropagation(); clicked.preventDefault(); };
    const ignoreClick = () => {
      window.addEventListener("click", swallowClick, true);
      setTimeout(() => window.removeEventListener("click", swallowClick, true));
    };
    const finish = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", finish);
      window.removeEventListener("keydown", cancel, true);
      stop.current = null;
      setDrag(null);
    };
    const drop = () => {
      const dropped = current;
      finish();
      if (dropped) ignoreClick();
      if (dropped?.accepted && !latest.current.stage?.busy) latest.current.onDrop(entry, dropped.layers);
    };
    const cancel = (pressed: KeyboardEvent) => {
      if (pressed.key !== "Escape" || !current) return;
      pressed.preventDefault();
      pressed.stopPropagation();
      finish();
      window.addEventListener("pointerup", ignoreClick, { once: true });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
    window.addEventListener("keydown", cancel, true);
    stop.current = finish;
  }, []);
  return { drag, begin };
}
