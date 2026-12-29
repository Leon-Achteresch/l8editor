import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { scrubTime } from "@/editor/timeline/lib/scrub-time";
import { orderedRange } from "../lib/note-time";
import type { NoteGestureOptions, NoteRange } from "../types/studio-notes";

const DRAG_THRESHOLD = 4;

export function useNoteGesture({ duration, frameRate, disabled, onPick }: NoteGestureOptions) {
  const press = useRef<{ pointer: number; x: number; time: number; dragged: boolean } | null>(null);
  const [range, setRange] = useState<NoteRange | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const timeAt = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return scrubTime(event.clientX, left, width, duration, frameRate);
  };
  const reset = () => { press.current = null; setRange(null); setHover(null); };
  return {
    range, hover,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (disabled || event.button !== 0 || event.target !== event.currentTarget) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const time = timeAt(event);
        press.current = { pointer: event.pointerId, x: event.clientX, time, dragged: false };
        setHover(null);
        setRange({ from: time, to: null });
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (disabled) return;
        const current = press.current;
        if (!current) { setHover(event.target === event.currentTarget ? timeAt(event) : null); return; }
        if (current.pointer !== event.pointerId) return;
        current.dragged ||= Math.abs(event.clientX - current.x) >= DRAG_THRESHOLD;
        if (current.dragged) setRange(orderedRange(current.time, timeAt(event)));
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        const current = press.current;
        if (!current || current.pointer !== event.pointerId) return;
        const picked = current.dragged ? orderedRange(current.time, timeAt(event)) : { from: current.time, to: null };
        reset();
        onPick(picked);
      },
      onPointerCancel: reset,
      onPointerLeave: () => setHover(null),
    },
  };
}
