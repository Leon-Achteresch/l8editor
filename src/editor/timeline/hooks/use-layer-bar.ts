import { useRef, useState } from "react";
import { snapTimelineTime } from "../lib/timeline-scale";
import type { TimelineLayerBarProps } from "../types/row";
import type { LayerBarGesture, LayerBarOperation, LayerBarPointerEvent } from "../types/gesture";

const DRAG_THRESHOLD = 3;

export function useLayerBar({ layer, duration, frameRate, busy, execute }: TimelineLayerBarProps) {
  const gesture = useRef<LayerBarGesture | null>(null);
  const moved = useRef(false);
  const [delta, setDelta] = useState(0);
  const [operation, setOperation] = useState<LayerBarOperation>("move");
  const begin = (event: LayerBarPointerEvent, next: LayerBarOperation) => {
    if (gesture.current || busy || layer.switches?.locked || event.button !== 0) return;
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
  const end = (event: LayerBarPointerEvent) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    const amount = offset(event);
    moved.current = moved.current || Math.abs(event.clientX - current.x) > DRAG_THRESHOLD;
    cancel();
    if (!moved.current || !amount) return;
    void execute("layer.timing", { layers: [layer.id], ...(current.operation === "move" ? { delta: amount } : { [current.operation]: layer[current.operation] + amount }) });
  };
  return { begin, move, end, cancel, moved, start: layer.in + (operation !== "out" ? delta : 0), endTime: layer.out + (operation !== "in" ? delta : 0) };
}
