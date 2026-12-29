import { useEffect, useRef } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { clampShare } from "../lib/point";
import type { PointDragOptions } from "../types/addon-point";

const STEP = 0.02;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

export function usePointDrag({ point, disabled, onChange }: PointDragOptions) {
  const area = useRef<HTMLDivElement>(null);
  const release = useRef<(() => void) | null>(null);
  useEffect(() => () => release.current?.(), []);

  function start(event: PointerEvent<HTMLDivElement>) {
    const target = area.current;
    if (disabled || !target || event.button !== 0) return;
    event.preventDefault();
    const box = target.getBoundingClientRect();
    const place = (x: number, y: number) => onChange([clampShare((x - box.left) / box.width), clampShare((y - box.top) / box.height)]);
    const move = (next: globalThis.PointerEvent) => place(next.clientX, next.clientY);
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      release.current = null;
    };
    release.current?.();
    release.current = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    place(event.clientX, event.clientY);
  }

  function nudge(event: KeyboardEvent) {
    const arrow = ARROWS[event.key];
    if (!arrow || disabled) return;
    event.preventDefault();
    onChange([clampShare(point[0] + arrow[0]), clampShare(point[1] + arrow[1])]);
  }

  return { area, start, nudge };
}
