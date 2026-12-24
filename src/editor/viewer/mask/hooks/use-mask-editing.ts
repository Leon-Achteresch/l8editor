import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { applyMatrix, IDENTITY, inverseMatrix } from "../../lib/geometry";
import type { Point } from "../../types/scene";
import { deletePointsBatch, featherBatch, shapeBatch } from "../lib/mask-batch";
import { MIN_POINTS, nearestSpot, reshape } from "../lib/mask-shape";
import type { LayerMask, MaskDrag, MaskDraft, MaskEditorProps, MaskGrip } from "../types/mask";

const DRAG_THRESHOLD = 3;
const ARROWS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FAST_STEP = 10;

export function useMaskEditing({ comp, layer, masks, width, height, time, busy, onPreview, onCommit, onCancel, onClose }: MaskEditorProps) {
  const surface = useRef<SVGSVGElement>(null);
  const drag = useRef<MaskDrag | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [draft, setDraft] = useState<MaskDraft | null>(null);
  const active = masks.find((mask) => mask.uid === chosen) ?? masks[masks.length - 1];
  const selected = picked.filter((index) => index < active.shape.vertices.length);
  const toLayer = useMemo(() => inverseMatrix(layer.matrix) ?? IDENTITY, [layer.matrix]);
  const target = { comp, layer: layer.id, time };

  const layerPoint = (event: { clientX: number; clientY: number }): Point => {
    const box = surface.current?.getBoundingClientRect();
    if (!box?.width || !box.height) return [0, 0];
    return applyMatrix(toLayer, [(event.clientX - box.left) / box.width * width, (event.clientY - box.top) / box.height * height]);
  };
  const choose = (mask: LayerMask, points: number[]) => { setChosen(mask.uid); setPicked(points); };
  const cancel = () => { drag.current = null; setDraft(null); onCancel(); };

  const grab = (event: PointerEvent, grip: MaskGrip, mask = active) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    surface.current?.focus();
    if (busy || drag.current || draft) return;
    if (mask !== active) choose(mask, []);
    drag.current = { pointer: event.pointerId, grip, from: layerPoint(event), client: [event.clientX, event.clientY], dragged: false, mask };
  };
  const release = (event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    surface.current?.focus();
    if (!drag.current) setPicked([]);
  };
  const grabPoint = (event: PointerEvent, index: number) => {
    const known = selected.includes(index);
    const next = event.shiftKey ? known ? selected.filter((other) => other !== index) : [...selected, index] : known ? selected : [index];
    if (event.button === 0) setPicked(next);
    grab(event, { kind: "points", indexes: next });
  };
  const follow = ({ mask, grip, from }: MaskDrag, event: PointerEvent): MaskDraft => {
    const to = layerPoint(event);
    return { mask: mask.uid, shape: reshape(mask.shape, grip, { from, to, shift: event.shiftKey, alt: event.altKey }),
      feather: grip.kind === "feather" ? Math.max(0, mask.feather[0] + to[0] - from[0]) : mask.feather[0] };
  };
  const batchFor = ({ grip, mask }: MaskDrag, next: MaskDraft) => grip.kind === "feather" ? featherBatch(target, mask, next.feather) : shapeBatch(target, mask, next.shape);
  const move = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (!current.dragged && Math.hypot(event.clientX - current.client[0], event.clientY - current.client[1]) < DRAG_THRESHOLD) return;
    if (!current.dragged) surface.current?.setPointerCapture(event.pointerId);
    current.dragged = true;
    const next = follow(current, event);
    setDraft(next);
    onPreview(batchFor(current, next));
  };
  const insertPoint = async (mask: LayerMask, point: Point) => {
    const spot = nearestSpot(mask.shape, point);
    if (spot && await onCommit("mask.insertVertex", { comp, layer: layer.id, mask: mask.uid, segment: spot.segment, t: spot.t })) choose(mask, [spot.segment + 1]);
  };
  const end = async (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    drag.current = null;
    if (!current.dragged) {
      if (current.grip.kind === "outline") await insertPoint(current.mask, current.from);
      if (current.grip.kind === "move") setPicked([]);
      return;
    }
    const next = follow(current, event);
    setDraft(next);
    try { await onCommit("engine.batch", batchFor(current, next)); }
    finally { setDraft(null); }
  };
  const convert = (index: number) => { if (!busy) void onCommit("mask.convertVertex", { comp, layer: layer.id, mask: active.uid, index }); };
  const removePoints = async () => {
    if (active.shape.vertices.length - selected.length < MIN_POINTS) return;
    if (await onCommit("engine.batch", deletePointsBatch(layer.id, active, selected))) setPicked([]);
  };
  const nudge = (step: Point) => {
    const from = applyMatrix(toLayer, [0, 0]);
    const to = applyMatrix(toLayer, step);
    const grip: MaskGrip = selected.length ? { kind: "points", indexes: selected } : { kind: "move" };
    void onCommit("engine.batch", shapeBatch(target, active, reshape(active.shape, grip, { from, to, shift: false, alt: false })));
  };
  const keyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const arrow = ARROWS[event.key];
    const erase = event.key === "Delete" || event.key === "Backspace";
    if (!arrow && !erase && event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") { if (drag.current) cancel(); else onClose(); return; }
    if (busy || drag.current) return;
    if (erase) { if (selected.length) void removePoints(); return; }
    const reach = event.shiftKey ? FAST_STEP : 1;
    nudge([arrow[0] * reach, arrow[1] * reach]);
  };
  const shown = draft?.mask === active.uid ? draft : { shape: active.shape, feather: active.feather[0] };
  return { surface, active, selected, shown, grab, release, grabPoint, move, end, cancel, convert, keyDown };
}
