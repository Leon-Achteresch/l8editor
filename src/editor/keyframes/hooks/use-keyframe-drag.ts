import { useRef } from "react";
import type { PointerEvent } from "react";
import { timelinePercent } from "../../timeline/lib/timeline-scale";
import { KEPT_KEYFRAMES, keyframeDragBatch, keyframeDragRange, keyframeTransform } from "../lib/keyframe-drag";
import type { KeyframeDragGesture, KeyframeDragTarget, KeyframeTransform } from "../types/keyframe-drag";

const DRAG_THRESHOLD = 3;
const ROWS = ".layer-property-keys";
const SELECTED = ".keyframe-marker[aria-pressed=true]";

function selectedTimes(root: HTMLElement) {
  return [...root.querySelectorAll(ROWS)].map((row) => [...row.querySelectorAll<HTMLElement>(SELECTED)].map((marker) => Number(marker.dataset.compTime)));
}

function show(root: HTMLElement, { offset, scale, anchor }: KeyframeTransform, duration: number) {
  root.style.setProperty("--key-shift", `${timelinePercent(offset, duration)}%`);
  root.style.setProperty("--key-scale", String(scale));
  root.style.setProperty("--key-anchor", `${timelinePercent(anchor, duration)}%`);
}

export function useKeyframeDrag(target?: KeyframeDragTarget) {
  const gesture = useRef<KeyframeDragGesture | null>(null);
  const moved = useRef(false);

  const clear = (root: HTMLElement, marker: HTMLElement) => {
    delete root.dataset.keyDrag;
    delete marker.dataset.dragging;
  };
  const begin = (event: PointerEvent<HTMLButtonElement>) => {
    const row = event.currentTarget.closest<HTMLElement>(ROWS);
    const root = event.currentTarget.closest<HTMLElement>(".layer-timeline-body");
    moved.current = false;
    if (!target || target.disabled || !row || !root || gesture.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { pointer: event.pointerId, x: event.clientX, width: row.getBoundingClientRect().width, root, started: false, transform: KEPT_KEYFRAMES,
      ...keyframeDragRange(target.selected ? selectedTimes(root) : [[target.time]]) };
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const current = gesture.current;
    if (!target || !current || current.pointer !== event.pointerId || current.width <= 0) return;
    const distance = event.clientX - current.x;
    if (!current.started && Math.abs(distance) <= DRAG_THRESHOLD) return;
    if (!current.started) {
      current.started = true;
      moved.current = true;
      current.root.dataset.keyDrag = target.selected ? "selection" : "single";
      event.currentTarget.dataset.dragging = "true";
    }
    current.transform = keyframeTransform(target.time, distance / current.width * target.duration, event.altKey, current, target.frameRate);
    show(current.root, current.transform, target.duration);
  };
  const cancel = (event: PointerEvent<HTMLButtonElement>) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    gesture.current = null;
    clear(current.root, event.currentTarget);
  };
  const end = async (event: PointerEvent<HTMLButtonElement>) => {
    const current = gesture.current;
    if (!target || !current || current.pointer !== event.pointerId) return;
    const marker = event.currentTarget;
    gesture.current = null;
    const { offset, scale } = current.transform;
    try {
      if (offset || scale !== 1) await target.execute("engine.batch", keyframeDragBatch(target, current.transform));
    } finally {
      clear(current.root, marker);
    }
  };
  return { begin, move, end, cancel, moved };
}
