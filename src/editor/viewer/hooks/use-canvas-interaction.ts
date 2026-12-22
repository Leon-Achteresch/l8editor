import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { applyMatrix, boxFromPoints, drawBox, hitLayer, moveDelta, snapMove, transformBatch, transformDraft } from "../lib/geometry";
import type { CanvasInteractionOptions } from "../types/canvas";
import type { CanvasGesture, Point, TextEdit, TransformMode } from "../types/scene";
import { useDragLayers } from "../drag/hooks/use-drag-layers";
import { useCanvasPreview } from "./use-canvas-preview";

const DRAG_THRESHOLD = 3;

export function useCanvasInteraction(options: CanvasInteractionOptions) {
  const { comp, layers, selectedLayers, time, busy, execute, viewportRef, stageRef, layout, tool, setTool, color, snapping, pan, setPan } = options;
  const [gesture, setGesture] = useState<CanvasGesture | null>(null);
  const active = useRef<CanvasGesture | null>(null);
  const startPan = useRef<Point>([0, 0]);
  const [textEdit, setTextEdit] = useState<TextEdit | null>(null);
  const preview = useCanvasPreview();
  const drag = useDragLayers(comp);
  const dragging = useRef(false);
  const { clear: clearPreview } = preview;
  const { clear: clearDrag } = drag;
  useEffect(() => {
    const cancelOnBlur = () => {
      if (!active.current) return;
      active.current = null; dragging.current = false; setGesture(null); clearPreview(); clearDrag();
    };
    window.addEventListener("blur", cancelOnBlur);
    return () => window.removeEventListener("blur", cancelOnBlur);
  }, [clearPreview, clearDrag]);
  const pointAt = (event: { clientX: number; clientY: number }): Point => {
    const rect = viewportRef.current?.getBoundingClientRect();
    return [(event.clientX - (rect?.left ?? 0) - layout.left) / layout.scale, (event.clientY - (rect?.top ?? 0) - layout.top) / layout.scale];
  };
  const update = (next: CanvasGesture | null) => { active.current = next; setGesture(next); };
  const cancel = () => { update(null); dragging.current = false; setTextEdit(null); preview.clear(); drag.clear(); stageRef.current?.focus(); };
  const previewText = (edit: TextEdit, text: string) => {
    const command = edit.layer === null ? "layer.newText" : "layer.setText";
    const params = edit.layer === null ? { comp: comp.id, text, position: edit.position, fill: color, justify: "left" }
      : { comp: comp.id, layer: edit.layer, text };
    preview.request({ comp: comp.id, time, batch: { label: "Edit Text", steps: [{ command, params }] } });
  };
  const editText = (edit: TextEdit) => { setTextEdit(edit); previewText(edit, edit.text); };
  const capture = (event: PointerEvent, next: CanvasGesture) => {
    event.preventDefault(); event.stopPropagation();
    viewportRef.current?.setPointerCapture?.(event.pointerId);
    stageRef.current?.focus();
    preview.clear();
    update(next);
  };
  const begin = (event: PointerEvent, mode?: TransformMode) => {
    if (event.button !== 0 || busy || textEdit || active.current) return;
    const start = pointAt(event);
    const base: CanvasGesture = { start, current: start, pointer: event.pointerId, layers: [], selection: selectedLayers,
      mode: "move", shift: event.shiftKey, alt: event.altKey };
    if (tool === "hand" && !mode) {
      startPan.current = pan;
      capture(event, { ...base, start: [event.clientX, event.clientY], current: [event.clientX, event.clientY], mode: "pan" }); return;
    }
    if (!mode && (start[0] < 0 || start[1] < 0 || start[0] > comp.width || start[1] > comp.height)) return;
    if (tool === "track" && !mode) { options.onTrackPoint(start); return; }
    if (tool === "text" && !mode) {
      event.preventDefault(); event.stopPropagation();
      const hit = hitLayer(layers, start, selectedLayers);
      editText({ layer: hit?.isText ? hit.id : null, text: hit?.isText ? hit.text ?? "" : "Text", position: start }); return;
    }
    if ((tool === "rect" || tool === "ellipse") && !mode) { capture(event, { ...base, mode: "draw" }); return; }
    const hit = mode ? layers.find((layer) => selectedLayers.includes(layer.id)) : hitLayer(layers, start, selectedLayers, event.altKey);
    if (!hit) { capture(event, { ...base, selection: event.shiftKey ? selectedLayers : [], mode: "marquee" }); return; }
    let selection = selectedLayers.includes(hit.id) ? selectedLayers : [hit.id];
    if (event.shiftKey && !mode) selection = selectedLayers.includes(hit.id) ? selectedLayers.filter((id) => id !== hit.id) : [...selectedLayers, hit.id];
    const editable = layers.filter((layer) => selection.includes(layer.id) && layer.editable);
    capture(event, { ...base, selection, layers: editable, mode: mode ?? "move" });
  };
  const move = (event: PointerEvent) => {
    const current = active.current;
    if (!current || current.pointer !== event.pointerId) return;
    const next: CanvasGesture = { ...current, current: current.mode === "pan" ? [event.clientX, event.clientY] : pointAt(event), shift: event.shiftKey, alt: event.altKey };
    update(next);
    if (["move", "scale", "rotate"].includes(next.mode) && next.layers.length && Math.hypot(next.current[0] - next.start[0], next.current[1] - next.start[1]) * layout.scale >= DRAG_THRESHOLD) {
      if (!dragging.current) {
        dragging.current = true;
        void drag.begin(next.layers.map((layer) => layer.id)).then((composed) => { if (!composed && active.current) previewNatively(active.current); });
      }
      if (!drag.move(draftsOf(next).map(({ layer, matrix }) => ({ id: layer.id, matrix })))) previewNatively(next);
    }
    if (current.mode === "pan") setPan([startPan.current[0] + event.clientX - current.start[0], startPan.current[1] + event.clientY - current.start[1]]);
  };
  const snapped = (current: CanvasGesture) => current.mode === "move" && snapping && !current.alt
    ? snapMove(current, layers, comp.width, comp.height, 6 / layout.scale) : { delta: moveDelta(current), guides: {} };
  const draftsOf = (current: CanvasGesture) => {
    const { delta } = snapped(current);
    return current.layers.map((layer) => transformDraft(layer, current, delta));
  };
  const previewNatively = (current: CanvasGesture) => {
    preview.request({ comp: comp.id, time, batch: transformBatch(comp.id, time, draftsOf(current), current.mode, current.selection) });
  };
  const end = async (event: PointerEvent) => {
    const current = active.current;
    if (!current || current.pointer !== event.pointerId) return;
    // The release can precede the last pointermove (notably for pen input).
    const final: CanvasGesture = { ...current, current: current.mode === "pan" ? [event.clientX, event.clientY] : pointAt(event), shift: event.shiftKey, alt: event.altKey };
    active.current = null;
    preview.stop();
    if (viewportRef.current?.hasPointerCapture?.(event.pointerId)) viewportRef.current.releasePointerCapture(event.pointerId);
    setGesture(final);
    const moved = Math.hypot(final.current[0] - final.start[0], final.current[1] - final.start[1]) * layout.scale >= DRAG_THRESHOLD;
    try {
      if (final.mode === "pan") return;
      if (final.mode === "draw" && moved) {
        const [x, y, width, height] = drawBox(final.start, final.current, final.shift);
        if (width * layout.scale < DRAG_THRESHOLD || height * layout.scale < DRAG_THRESHOLD) return;
        if (await execute("layer.newShape", { comp: comp.id, kind: tool, name: tool === "ellipse" ? "Ellipse" : "Rechteck", size: [width, height], position: [x + width / 2, y + height / 2], fill: color })) setTool("select");
        return;
      }
      if (final.mode === "marquee") {
        const bounds = boxFromPoints([final.start, final.current]);
        const hits = moved ? layers.filter((layer) => {
          if (layer.locked) return false;
          const box = boxFromPoints(layer.quad);
          return box[0] <= bounds[2] && box[2] >= bounds[0] && box[1] <= bounds[3] && box[3] >= bounds[1];
        }).map((layer) => layer.id) : [];
        await execute("layer.select", { comp: comp.id, layers: [...new Set([...final.selection, ...hits])] }); return;
      }
      if (moved && final.layers.length) {
        await execute("engine.batch", transformBatch(comp.id, time, draftsOf(final), final.mode, final.selection)); return;
      }
      if (final.selection.join() !== selectedLayers.join()) await execute("layer.select", { comp: comp.id, layers: final.selection });
    } finally { dragging.current = false; setGesture(null); preview.clear(); drag.clear(); }
  };
  const openText = () => {
    const layer = layers.find((item) => selectedLayers.includes(item.id) && item.isText && !item.locked);
    if (layer) editText({ layer: layer.id, text: layer.text ?? "", position: applyMatrix(layer.matrix, [layer.anchor[0], layer.anchor[1]]) });
  };
  const saveText = async (text: string) => {
    if (!textEdit) return false;
    preview.stop();
    const success = textEdit.layer === null
      ? await execute("layer.newText", { text, position: textEdit.position, fill: color, justify: "left" })
      : await execute("layer.setText", { comp: comp.id, layer: textEdit.layer, text });
    if (success) { setTextEdit(null); setTool("select"); preview.clear(); stageRef.current?.focus(); }
    return success;
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,button")) return;
    if (event.key === "Escape") {
      if (options.playback?.active || !active.current) return;
      event.preventDefault(); event.stopPropagation(); cancel(); return;
    }
    if (active.current) { event.preventDefault(); event.stopPropagation(); return; }
    if (busy || textEdit || event.metaKey || event.ctrlKey || event.altKey) return;
    const directions: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction || !selectedLayers.length) return;
    event.preventDefault(); event.stopPropagation();
    const amount = event.shiftKey ? 10 : 1;
    const current: CanvasGesture = { pointer: 0, mode: "move", start: [0, 0], current: [direction[0] * amount, direction[1] * amount], layers: layers.filter((layer) => layer.editable && selectedLayers.includes(layer.id)), selection: selectedLayers, shift: false, alt: false };
    if (current.layers.length) void execute("engine.batch", transformBatch(comp.id, time, current.layers.map((layer) => transformDraft(layer, current)), "move", selectedLayers));
  };
  const delta = gesture ? snapped(gesture) : null;
  const drafts = gesture && ["move", "scale", "rotate"].includes(gesture.mode) ? gesture.layers.map((layer) => transformDraft(layer, gesture, delta?.delta)) : [];
  const displayLayers = layers.map((layer) => {
    const draft = drafts.find((item) => item.layer.id === layer.id);
    return draft ? { ...layer, quad: draft.quad, matrix: draft.matrix } : layer;
  });
  return { gesture, textEdit, setTextEdit, displayLayers, dragSurface: drag.surface, previewFrame: preview.frame, previewError: preview.error, selected: gesture?.selection ?? selectedLayers, guides: delta?.guides ?? {},
    begin, move, end, cancel, keyDown, saveText, openText, lostCapture: () => { if (active.current) cancel(); }, previewText: (text: string) => { if (textEdit) previewText(textEdit, text); } };
}
