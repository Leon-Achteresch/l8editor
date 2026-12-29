import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { keysInside, marqueeRect } from "../lib/keyframe-marquee";
import type { KeyframeMarqueeOptions, MarqueeRect } from "../types/keyframe-marquee";

const DRAG_THRESHOLD = 3;

function isFreeSpace(target: Element, body: Element) {
  return target === body || (target.closest(".layer-time-cell") !== null && target.closest("button, [role=slider]") === null);
}

export function useKeyframeMarquee({ comp, busy, execute }: KeyframeMarqueeOptions) {
  const start = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [rect, setRect] = useState<MarqueeRect | null>(null);

  const begin = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target;
    if (busy || comp === undefined || event.button !== 0 || !(target instanceof Element) || !isFreeSpace(target, event.currentTarget)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from || from.pointer !== event.pointerId) return;
    if (!rect && Math.hypot(event.clientX - from.x, event.clientY - from.y) <= DRAG_THRESHOLD) return;
    const body = event.currentTarget.getBoundingClientRect();
    setRect(marqueeRect(from.x - body.left, from.y - body.top, event.clientX - body.left, event.clientY - body.top));
  };
  const cancel = () => {
    start.current = null;
    setRect(null);
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from || from.pointer !== event.pointerId) return;
    const drawn = rect !== null;
    cancel();
    if (!drawn) return;
    const keys = keysInside(event.currentTarget.querySelectorAll<HTMLElement>(".keyframe-marker[data-key]:not(:disabled)"), marqueeRect(from.x, from.y, event.clientX, event.clientY));
    void execute("keys.select", { comp, keys, timeBase: "layer", ...(event.shiftKey && { add: true }), ...(keys.length > 0 && { selectProperties: true }) });
  };
  return { rect, begin, move, end, cancel };
}
