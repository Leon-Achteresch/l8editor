import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { DRAG_THRESHOLD, FREE_JOIN, moveJoin } from "../lib/edge-time";
import type { JoinedEdgeProps, JoinGrip, JoinShares } from "../types/transitions";

export function useJoinDrag({ clip, side, medium, start, end, edge, range, frameRate, disabled, execute }: JoinedEdgeProps) {
  const limits = edge.limits ?? FREE_JOIN;
  const cut = side === "start" ? start : end;
  const saved: JoinShares = { before: cut - range[0], after: range[1] - cut };
  const gesture = useRef<{ pointer: number; x: number; secondsPerPixel: number; grip: JoinGrip; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [draft, setDraft] = useState<JoinShares | null>(null);
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  const shares = draft ?? saved;

  async function commit(next: JoinShares) {
    if (Math.abs(next.before - saved.before) + Math.abs(next.after - saved.after) < 1e-6) { setDraft(null); return; }
    setDraft(next);
    setPending(true);
    try {
      await execute("transition.edit", { layer: clip.id, edge: side, media: medium, before: next.before, after: next.after });
    } finally {
      setPending(false);
      setDraft(null);
    }
  }

  const sharesAt = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return null;
    if (Math.abs(event.clientX - current.x) > DRAG_THRESHOLD) current.moved = true;
    return current.moved ? moveJoin(saved, current.grip, (event.clientX - current.x) * current.secondsPerPixel, frameRate, limits) : null;
  };

  const pointerHandlers = (grip: JoinGrip) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const area = event.currentTarget.closest(".clip-edges")?.getBoundingClientRect();
      suppressClick.current = false;
      if (disabled || pending || gesture.current || event.button !== 0 || !area?.width) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = { pointer: event.pointerId, x: event.clientX, secondsPerPixel: (end - start) / area.width, grip, moved: false };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const next = sharesAt(event);
      if (next) setDraft(next);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (gesture.current?.pointer !== event.pointerId) return;
      const next = sharesAt(event);
      gesture.current = null;
      suppressClick.current = next !== null;
      if (next) void commit(next);
    },
    onPointerCancel() {
      if (!gesture.current) return;
      gesture.current = null;
      setDraft(null);
    },
  });

  const onKeyDown = (grip: JoinGrip) => (event: KeyboardEvent<HTMLElement>) => {
    suppressClick.current = false;
    if (disabled || pending) return;
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step) {
      event.preventDefault();
      event.stopPropagation();
      void commit(moveJoin(saved, grip, step * (event.shiftKey ? 10 : 1) / frameRate, frameRate, limits));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      event.stopPropagation();
      void execute("transition.remove", { layers: [clip.id], edge: side, media: medium });
    }
  };

  return {
    range: [cut - shares.before, cut + shares.after] as const, shares, dragging: draft !== null && !pending, open, setOpen,
    grip: (grip: JoinGrip) => ({ ...pointerHandlers(grip), onKeyDown: onKeyDown(grip) }),
    onClick() {
      if (!disabled && !suppressClick.current) setOpen(true);
      suppressClick.current = false;
    },
  };
}
