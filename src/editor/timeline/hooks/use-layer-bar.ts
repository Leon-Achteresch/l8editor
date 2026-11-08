import { useRef, useState } from "react";
import { snapTimelineTime } from "../lib/timeline-scale";
import type { TimelineLayerBarProps } from "../types/row";
import type { LayerBarGesture, LayerBarPendingRange, LayerBarOperation, LayerBarPointerEvent } from "../types/gesture";

const DRAG_THRESHOLD = 3;

export function useLayerBar({ layer, duration, frameRate, busy, execute }: TimelineLayerBarProps) {
  const gesture = useRef<LayerBarGesture | null>(null);
  const moved = useRef(false);
  const [pending, setPending] = useState<LayerBarPendingRange | null>(null);
  const [delta, setDelta] = useState(0);
  const [operation, setOperation] = useState<LayerBarOperation>("move");
  const begin = (event: LayerBarPointerEvent, next: LayerBarOperation) => {
    if (gesture.current || busy || pending || layer.switches?.locked || event.button !== 0) return;
    const graph = event.currentTarget.closest(".layer-time-cell");
    if (!graph) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { pointer: event.pointerId, x: event.clientX, width: graph.getBoundingClientRect().width, operation: next };
    moved.current = false;
    setOperation(next);
  };
  const offset = (event: LayerBarPointerEvent) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId || current.width <= 0) return 0;
    const raw = Math.round((event.clientX - current.x) / current.width * duration * frameRate) / frameRate;
    if (current.operation === "in") return snapTimelineTime(layer.in + raw, Math.min(duration, layer.out), frameRate) - layer.in;
    if (current.operation === "out") return Math.max(layer.in + 1 / frameRate, Math.min(duration, layer.out + raw)) - layer.out;
    return Math.max(-layer.in, Math.min(duration - layer.out, raw));
  };
  const move = (event: LayerBarPointerEvent) => {
    if (!gesture.current || gesture.current.pointer !== event.pointerId) return;
    const next = offset(event);
    if (Math.abs(event.clientX - gesture.current.x) > DRAG_THRESHOLD) moved.current = true;
    setDelta(next);
  };
  const cancel = (event?: LayerBarPointerEvent) => {
    if (event && gesture.current?.pointer !== event.pointerId) return;
    gesture.current = null; setDelta(0);
  };
  const end = async (event: LayerBarPointerEvent) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    const amount = offset(event);
    moved.current = moved.current || Math.abs(event.clientX - current.x) > DRAG_THRESHOLD;
    cancel();
    if (!moved.current || !amount) return;
    setPending({ start: layer.in + (current.operation !== "out" ? amount : 0), end: layer.out + (current.operation !== "in" ? amount : 0) });
    try { await execute("layer.timing", { layers: [layer.id], ...(current.operation === "move" ? { delta: amount } : { [current.operation]: layer[current.operation] + amount }) }); }
    finally { setPending(null); }
  };
  return { begin, move, end, cancel, moved, start: pending?.start ?? layer.in + (operation !== "out" ? delta : 0), endTime: pending?.end ?? layer.out + (operation !== "in" ? delta : 0) };
}
