import { useContext, useRef, useState } from "react";
import { SnapTargetsContext } from "../lib/snap-context";
import { clipReach } from "../lib/clip-reach";
import { snapOffset, snapTolerance } from "../lib/snap-edges";
import { snapTimelineTime } from "../lib/timeline-scale";
import type { LayerBarOptions } from "../types/row";
import type { LayerBarGesture, LayerBarPendingRange, LayerBarOperation, LayerBarPointerEvent } from "../types/gesture";

const DRAG_THRESHOLD = 3;
const EXACT_SECONDS = 1e-6;

export function useLayerBar({ layer, duration, frameRate, busy, execute, moving, bounds }: LayerBarOptions) {
  const gesture = useRef<LayerBarGesture | null>(null);
  const moved = useRef(false);
  const [pending, setPending] = useState<LayerBarPendingRange | null>(null);
  const [delta, setDelta] = useState(0);
  const [operation, setOperation] = useState<LayerBarOperation>("move");
  const [snapped, setSnapped] = useState(false);
  const snapTargets = useContext(SnapTargetsContext);
  const magnet = (event: LayerBarPointerEvent, active: LayerBarOperation, moveBy: number, tolerance: number) => {
    if (event.altKey || !moveBy) return null;
    const edges = [...(active !== "out" ? [layer.in + moveBy] : []), ...(active !== "in" ? [layer.out + moveBy] : [])];
    return snapOffset(edges, (active === "move" ? snapTargets?.(moving ?? [layer.id]) : snapTargets?.([layer.id], false)) ?? [], tolerance);
  };
  const begin = (event: LayerBarPointerEvent, next: LayerBarOperation) => {
    if (gesture.current || busy || pending || layer.switches?.locked || event.button !== 0) return;
    const graph = event.currentTarget.closest(".layer-time-cell,.timeline-track-clips");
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
    const free = Math.round((event.clientX - current.x) / current.width * duration * frameRate) / frameRate;
    const raw = free + (magnet(event, current.operation, free, snapTolerance(current.width, duration)) ?? 0);
    if (current.operation === "in") return Math.max(bounds?.start ?? 0, snapTimelineTime(layer.in + raw, Math.min(duration, layer.out), frameRate)) - layer.in;
    if (current.operation === "out") return Math.max(layer.in + 1 / frameRate, Math.min(clipReach(layer, duration, frameRate), bounds?.end ?? Infinity, layer.out + raw)) - layer.out;
    return Math.max(Math.min(0, -layer.in), Math.min(Math.max(0, duration - layer.out), raw));
  };
  const move = (event: LayerBarPointerEvent) => {
    if (!gesture.current || gesture.current.pointer !== event.pointerId) return;
    const next = offset(event);
    setSnapped(magnet(event, gesture.current.operation, next, EXACT_SECONDS) !== null);
    if (Math.abs(event.clientX - gesture.current.x) > DRAG_THRESHOLD) moved.current = true;
    setDelta(next);
  };
  const cancel = (event?: LayerBarPointerEvent) => {
    if (event && gesture.current?.pointer !== event.pointerId) return;
    gesture.current = null; setDelta(0); setSnapped(false);
  };
  const end = async (event: LayerBarPointerEvent) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    const amount = offset(event);
    moved.current = moved.current || Math.abs(event.clientX - current.x) > DRAG_THRESHOLD;
    cancel();
    if (!moved.current || !amount) return;
    const extend = current.operation === "out" && layer.out + amount > Math.max(duration, layer.out);
    setPending({ start: layer.in + (current.operation !== "out" ? amount : 0), end: layer.out + (current.operation !== "in" ? amount : 0) });
    try { await execute("layer.timing", current.operation === "move" ? { layers: moving ?? [layer.id], delta: amount } : { layers: [layer.id], [current.operation]: layer[current.operation] + amount, ...(extend && { extend }) }); }
    finally { setPending(null); }
  };
  return { begin, move, end, cancel, moved, snapped, start: pending?.start ?? layer.in + (operation !== "out" ? delta : 0), endTime: pending?.end ?? layer.out + (operation !== "in" ? delta : 0) };
}
