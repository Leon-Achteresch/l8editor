import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { DRAG_THRESHOLD, fadeLength, snapToFrame } from "../lib/edge-time";
import type { FadeEdgeProps } from "../types/transitions";

export function useFadeHandle({ clip, side, medium, start, end, edge, limit, frameRate, disabled, execute }: FadeEdgeProps) {
  const gesture = useRef<{ pointer: number; x: number; secondsPerPixel: number; base: number; moved: boolean } | null>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  const saved = edge?.effective ?? 0;
  const direction = side === "start" ? 1 : -1;

  async function commit(length: number) {
    if (length === saved) { setDraft(null); return; }
    setDraft(length);
    setPending(true);
    try {
      await execute("layer.fade", { layers: [clip.id], [side === "start" ? "in" : "out"]: length, media: medium });
    } finally {
      setPending(false);
      setDraft(null);
    }
  }

  const lengthAt = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return null;
    if (Math.abs(event.clientX - current.x) > DRAG_THRESHOLD) current.moved = true;
    if (!current.moved) return null;
    return fadeLength(current.base, (event.clientX - current.x) * current.secondsPerPixel * direction, limit, frameRate);
  };

  return {
    length: draft ?? saved, dragging: draft !== null && !pending, open, setOpen,
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const area = event.currentTarget.closest(".clip-edges")?.getBoundingClientRect();
      if (disabled || pending || gesture.current || event.button !== 0 || !area?.width) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = { pointer: event.pointerId, x: event.clientX, secondsPerPixel: (end - start) / area.width, base: saved, moved: false };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const length = lengthAt(event);
      if (length !== null) setDraft(length);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (gesture.current?.pointer !== event.pointerId) return;
      const length = lengthAt(event);
      gesture.current = null;
      if (length !== null) void commit(length);
      else if (edge) setOpen(true);
    },
    onPointerCancel() {
      if (!gesture.current) return;
      gesture.current = null;
      setDraft(null);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (disabled || pending) return;
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (step) {
        event.preventDefault();
        event.stopPropagation();
        void commit(fadeLength(snapToFrame(saved, frameRate), step * direction * (event.shiftKey ? 10 : 1) / frameRate, limit, frameRate));
      } else if (edge && (event.key === "Delete" || event.key === "Backspace")) {
        event.preventDefault();
        event.stopPropagation();
        void execute("transition.remove", { layers: [clip.id], edge: side, media: medium });
      } else if (edge && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(true);
      }
    },
  };
}
