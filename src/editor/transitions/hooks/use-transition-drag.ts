import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { DRAG_THRESHOLD } from "../lib/edge-time";
import { transitionTargetAt } from "../lib/transition-target";
import type { TransitionDragOptions, TransitionDragState } from "../types/transition-library";
import type { TransitionKind } from "../types/transitions";

export function useTransitionDrag({ settings, disabled, execute }: TransitionDragOptions) {
  const [drag, setDrag] = useState<TransitionDragState | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function begin(event: ReactPointerEvent<HTMLElement>, kind: TransitionKind) {
    if (disabled || event.button !== 0 || stop.current) return;
    const { pointerId, clientX: startX, clientY: startY } = event;
    const chosen = { ...settings, kind };
    let current: TransitionDragState | null = null;
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      if (!current && Math.hypot(next.clientX - startX, next.clientY - startY) <= DRAG_THRESHOLD) return;
      const target = transitionTargetAt(document.elementsFromPoint(next.clientX, next.clientY), next.clientX, chosen.duration);
      current = { kind, x: next.clientX, y: next.clientY, target };
      setDrag(current);
    };
    const finish = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const target = current?.target;
      stop.current?.();
      if (!target) return;
      const { layer, edge } = target;
      const { duration, ...look } = chosen;
      if (target.replaces) void execute("transition.edit", { layer, edge, ...look });
      else void execute("transition.apply", { edges: [{ layer, edge }], ...look, duration });
    };
    const cancel = (next: PointerEvent) => { if (next.pointerId === pointerId) stop.current?.(); };
    const escape = (next: KeyboardEvent) => {
      if (next.key !== "Escape") return;
      next.preventDefault();
      next.stopPropagation();
      stop.current?.();
    };
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape, true);
      stop.current = null;
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", escape, true);
  }

  return { drag, begin };
}
