import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { useMaskEditingStore } from "@/stores/mask-editing-store";
import { EditorActivityContext } from "../../../lib/editor-activity-context";
import { applyMatrix, IDENTITY, inverseMatrix } from "../../lib/geometry";
import type { Point } from "../../types/scene";
import { deletePointsBatch, featherBatch, insertPointBatch, shapeBatch } from "../lib/mask-batch";
import { MIN_POINTS, nearestSpot, reshape, softer } from "../lib/mask-shape";
import type { LayerMask, MaskDrag, MaskDraft, MaskEditorProps, MaskGrip, MaskPress } from "../types/mask";

const DRAG_THRESHOLD = 3;
const DOUBLE_CLICK_MS = 400;
const ARROWS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FAST_STEP = 10;

export function useMaskEditing({ comp, layer, masks, width, height, time, busy, onPreview, onCommit, onCancel, onClose }: MaskEditorProps) {
  const running = useContext(EditorActivityContext);
  const surface = useRef<SVGSVGElement>(null);
  const drag = useRef<MaskDrag | null>(null);
  const saving = useRef(false);
  const lastPress = useRef<MaskPress | null>(null);
  const abandon = useRef(onCancel);
  const selection = useMaskEditingStore((state) => state.selection);
  const select = useMaskEditingStore((state) => state.select);
  const setErase = useMaskEditingStore((state) => state.setErase);
  const [draft, setDraft] = useState<MaskDraft | null>(null);
  const active = masks.find((mask) => mask.uid === selection.mask) ?? masks[masks.length - 1];
  const selected = selection.points.filter((index) => index < active.shape.vertices.length);
  const toLayer = useMemo(() => inverseMatrix(layer.matrix) ?? IDENTITY, [layer.matrix]);
  const target = { comp, layer: layer.id, time };
  useLayoutEffect(() => { abandon.current = onCancel; }, [onCancel]);
  useEffect(() => () => { if (drag.current) abandon.current(); }, []);

  const blocked = () => busy || running.get() || saving.current || drag.current !== null;
  const commit = async (command: string, params: Record<string, unknown>) => {
    saving.current = true;
    try { return await onCommit(command, params); }
    finally { saving.current = false; setDraft(null); }
  };
  const layerPoint = (event: { clientX: number; clientY: number }): Point => {
    const box = surface.current?.getBoundingClientRect();
    if (!box?.width || !box.height) return [0, 0];
    return applyMatrix(toLayer, [(event.clientX - box.left) / box.width * width, (event.clientY - box.top) / box.height * height]);
  };
  const choose = (mask: LayerMask, points: number[]) => select({ mask: mask.uid, points });
  const cancel = () => { drag.current = null; setDraft(null); onCancel(); };

  const take = (event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    surface.current?.focus();
  };
  const grab = (event: PointerEvent, grip: MaskGrip, mask = active) => {
    if (event.button !== 0) return;
    take(event);
    if (blocked()) return;
    if (mask !== active) choose(mask, []);
    surface.current?.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, grip, from: layerPoint(event), client: [event.clientX, event.clientY], dragged: false, mask, time };
  };
  const release = (event: PointerEvent) => {
    if (event.button !== 0) return;
    take(event);
    if (!drag.current) choose(active, []);
  };
  const grabPoint = (event: PointerEvent, index: number) => {
    const known = selected.includes(index);
    const next = event.shiftKey ? known ? selected.filter((other) => other !== index) : [...selected, index] : known ? selected : [index];
    if (event.button === 0 && !blocked()) choose(active, next);
    grab(event, { kind: "points", indexes: next, pressed: index });
  };
  const follow = ({ mask, grip, from }: MaskDrag, event: PointerEvent): MaskDraft => {
    const to = layerPoint(event);
    return { mask: mask.uid, shape: reshape(mask.shape, grip, { from, to, shift: event.shiftKey, alt: event.altKey }),
      feather: grip.kind === "feather" ? softer(mask.feather, to[0] - from[0]) : mask.feather };
  };
  const batchFor = ({ grip, mask }: MaskDrag, next: MaskDraft) => grip.kind === "feather" ? featherBatch(target, mask, next.feather) : shapeBatch(target, mask, next.shape);
  const outdated = ({ mask, time: started }: MaskDrag) => {
    const now = masks.find(({ uid }) => uid === mask.uid);
    return started !== time || JSON.stringify([now?.shape, now?.feather]) !== JSON.stringify([mask.shape, mask.feather]);
  };
  const move = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (event.buttons === 0 || outdated(current)) { cancel(); return; }
    if (!current.dragged && Math.hypot(event.clientX - current.client[0], event.clientY - current.client[1]) < DRAG_THRESHOLD) return;
    current.dragged = true;
    const next = follow(current, event);
    setDraft(next);
    onPreview(batchFor(current, next));
  };
  const insertPoint = async (mask: LayerMask, point: Point) => {
    const spot = nearestSpot(mask.shape, point);
    if (spot && await commit("engine.batch", insertPointBatch(target, mask, spot))) choose(mask, [spot.segment + 1]);
  };
  const pressPoint = async (mask: LayerMask, index: number, at: number) => {
    const last = lastPress.current;
    lastPress.current = { mask: mask.uid, index, at };
    if (last?.mask !== mask.uid || last.index !== index || at - last.at > DOUBLE_CLICK_MS) return;
    lastPress.current = null;
    await commit("mask.convertVertex", { comp, layer: layer.id, mask: mask.uid, index });
  };
  const end = async (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (outdated(current)) { cancel(); return; }
    drag.current = null;
    const { grip, mask, dragged } = current;
    if (!dragged) {
      if (grip.kind === "outline") await insertPoint(mask, current.from);
      if (grip.kind === "points" && !event.shiftKey) await pressPoint(mask, grip.pressed, event.timeStamp);
      if (grip.kind === "move") choose(active, []);
      return;
    }
    const next = follow(current, event);
    setDraft(next);
    await commit("engine.batch", batchFor(current, next));
  };
  const removePoints = async () => {
    if (active.shape.vertices.length - selected.length < MIN_POINTS) return;
    if (await commit("engine.batch", deletePointsBatch(layer.id, active, selected))) choose(active, []);
  };
  const erase = () => { if (!blocked() && selected.length) void removePoints(); };
  const eraseNow = useRef(erase);
  useLayoutEffect(() => { eraseNow.current = erase; });
  useEffect(() => {
    setErase(() => eraseNow.current());
    return () => setErase(null);
  }, [setErase]);
  const nudge = (step: Point) => {
    const from = applyMatrix(toLayer, [0, 0]);
    const to = applyMatrix(toLayer, step);
    const grip: MaskGrip = selected.length ? { kind: "points", indexes: selected, pressed: selected[0] } : { kind: "move" };
    void commit("engine.batch", shapeBatch(target, active, reshape(active.shape, grip, { from, to, shift: false, alt: false })));
  };
  const keyDown = (event: KeyboardEvent) => {
    const dragging = drag.current !== null;
    const arrow = ARROWS[event.key];
    const erases = event.key === "Delete" || event.key === "Backspace";
    const own = !event.ctrlKey && !event.metaKey && !event.altKey && (arrow || erases || event.key === "Escape");
    if (!dragging && !own) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") { if (dragging) cancel(); else onClose(); return; }
    if (erases) { erase(); return; }
    if (blocked()) return;
    const reach = event.shiftKey ? FAST_STEP : 1;
    nudge([arrow[0] * reach, arrow[1] * reach]);
  };
  const shown = draft?.mask === active.uid ? draft : active;
  return { surface, active, selected, shown, grab, release, grabPoint, move, end, cancel, keyDown };
}
