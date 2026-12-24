import { useCallback, useContext, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { EditorActivityContext } from "../../lib/editor-activity-context";
import { createLiveValue } from "../../playback/lib/live-value";
import { useDragLayers } from "../drag/hooks/use-drag-layers";
import { CAMERA_KEY_STEP, cameraBatch, hasActiveCamera } from "../lib/camera-gesture";
import { createFrameTask } from "../lib/frame-task";
import { applyMatrix, hitLayer, nearestCorner, transformBatch, transformDraft } from "../lib/geometry";
import { gestureCommit } from "../lib/gesture-commit";
import { gestureView, transforms } from "../lib/gesture-view";
import { DEGREES_PER_PIXEL } from "../lib/space-draft";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { CanvasPreviewRequest } from "../types/preview";
import type { CanvasInteractionOptions } from "../types/canvas";
import type { GestureView } from "../types/gesture";
import type { CameraMotion, CanvasGesture, Point, TextEdit, TransformMode, ViewerLayer } from "../types/scene";
import { useAfterCommit } from "./use-after-commit";
import { useCanvasPreview } from "./use-canvas-preview";
import { newTextLength } from "../../lib/new-text-length";

const DRAG_THRESHOLD = 3;

export function useCanvasInteraction(options: CanvasInteractionOptions) {
  const { comp, layers, selectedLayers, time, busy, execute, viewportRef, stageRef, layout, tool, setTool, color, snapping, pan } = options;
  const running = useContext(EditorActivityContext);
  const [view] = useState(() => createLiveValue<GestureView | null>(null));
  const [frame] = useState(createFrameTask);
  const active = useRef<CanvasGesture | null>(null);
  const releasing = useRef<object | null>(null);
  const startPan = useRef<Point>([0, 0]);
  const [textEdit, setTextEdit] = useState<TextEdit | null>(null);
  const afterCommit = useAfterCommit();
  const preview = useCanvasPreview();
  const drag = useDragLayers(comp);
  const { clear: clearPreview } = preview;
  const { clear: clearDrag } = drag;
  const scene = { comp, layers, time, scale: layout.scale, snapping };

  const reset = useCallback(() => {
    active.current = null;
    releasing.current = null;
    frame.cancel();
    view.set(null);
    clearPreview();
    clearDrag();
  }, [frame, view, clearPreview, clearDrag]);
  useEffect(() => {
    const cancelOnBlur = () => { if (active.current) reset(); };
    window.addEventListener("blur", cancelOnBlur);
    return () => { window.removeEventListener("blur", cancelOnBlur); reset(); };
  }, [reset]);

  const pointAt = (event: { clientX: number; clientY: number }): Point => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const [x, y] = pan.get();
    return [(event.clientX - (rect?.left ?? 0) - layout.left - x) / layout.scale, (event.clientY - (rect?.top ?? 0) - layout.top - y) / layout.scale];
  };
  const cancel = () => {
    if (!releasing.current || textEdit) reset();
    setTextEdit(null);
    stageRef.current?.focus();
  };
  const hold = () => {
    const token = {};
    releasing.current = token;
    preview.stop();
    return token;
  };
  const release = (token: object) => afterCommit(() => {
    const finish = () => { if (releasing.current === token) reset(); };
    const image = stageRef.current?.querySelector<HTMLImageElement>("img.composition-frame");
    if (image?.decode) void image.decode().then(finish, finish);
    else finish();
  });

  const moveCamera = (motion: CameraMotion) => cameraBatch(comp.id, motion, hasActiveCamera(comp, time), selectedLayers);
  const paint = (gesture: CanvasGesture) => {
    if (gesture.mode === "pan") {
      pan.set([startPan.current[0] + gesture.current[0] - gesture.start[0], startPan.current[1] + gesture.current[1] - gesture.start[1]]);
      return;
    }
    const next = gestureView(gesture, scene);
    view.set(next);
    if (gesture.mode === "camera" && gesture.dragged && active.current) preview.request({ comp: comp.id, time, batch: moveCamera(gesture) });
    if (!next.drafts.length || drag.move(next.drafts.map(({ layer, matrix }) => ({ id: layer.id, matrix }))) || !active.current) return;
    preview.request({ comp: comp.id, time, batch: transformBatch(comp.id, time, next.drafts, gesture.mode, gesture.selection, comp.layers) });
  };
  const follow = (gesture: CanvasGesture, event: PointerEvent): CanvasGesture => {
    const point: Point = gesture.mode === "pan" ? [event.clientX, event.clientY] : pointAt(event);
    const current: Point = [point[0] + gesture.grab[0], point[1] + gesture.grab[1]];
    const distance = Math.hypot(current[0] - gesture.start[0], current[1] - gesture.start[1]) * layout.scale;
    return { ...gesture, current, dragged: gesture.dragged || distance >= DRAG_THRESHOLD, shift: event.shiftKey, alt: event.altKey };
  };

  const previewText = (edit: TextEdit, text: string) => {
    const command = edit.layer === null ? "layer.newText" : "layer.setText";
    const params = edit.layer === null ? { comp: comp.id, text, position: edit.position, fill: color, justify: "left" }
      : { comp: comp.id, layer: edit.layer, text };
    preview.request({ comp: comp.id, time, batch: { label: "Edit Text", steps: [{ command, params }] } });
  };
  const editText = (edit: TextEdit) => { setTextEdit(edit); previewText(edit, edit.text); };
  const editLayerText = (layer: ViewerLayer | undefined) => {
    if (layer?.isText && !layer.locked) editText({ layer: layer.id, text: layer.text ?? "", position: applyMatrix(layer.matrix, [layer.anchor[0], layer.anchor[1]]) });
  };
  const openText = () => editLayerText(layers.find((item) => selectedLayers.includes(item.id) && item.isText && !item.locked));
  const openTextAt = (event: { clientX: number; clientY: number }) => {
    if (tool !== "select" || textEdit) return;
    const point = pointAt(event);
    editLayerText([hitLayer(layers, point, selectedLayers), hitLayer(layers, point, [])].find((layer) => layer?.isText));
  };
  const saveText = async (text: string) => {
    if (!textEdit) return false;
    const token = hold();
    let success = false;
    try {
      success = textEdit.layer === null
        ? await execute("layer.newText", { text, position: textEdit.position, fill: color, justify: "left", ...newTextLength() })
        : await execute("layer.setText", { comp: comp.id, layer: textEdit.layer, text });
    } finally { if (!success && releasing.current === token) releasing.current = null; }
    if (success) { setTextEdit(null); setTool("select"); release(token); stageRef.current?.focus(); }
    return success;
  };

  const capture = (event: PointerEvent, gesture: CanvasGesture) => {
    event.preventDefault(); event.stopPropagation();
    viewportRef.current?.setPointerCapture?.(event.pointerId);
    stageRef.current?.focus();
    reset();
    active.current = gesture;
    view.set(gestureView(gesture, scene));
  };
  const begin = (event: PointerEvent, mode?: TransformMode) => {
    if (event.button !== 0 || busy || running.get() || textEdit || active.current || releasing.current) return;
    const start = pointAt(event);
    const base: CanvasGesture = { start, current: start, grab: [0, 0], dragged: false, pointer: event.pointerId, layers: [], selection: selectedLayers, click: selectedLayers,
      mode: "move", shift: event.shiftKey, alt: event.altKey };
    if (tool === "hand" && !mode) {
      startPan.current = pan.get();
      capture(event, { ...base, start: [event.clientX, event.clientY], current: [event.clientX, event.clientY], mode: "pan" }); return;
    }
    if (tool === "camera" && !mode) { capture(event, { ...base, mode: "camera" }); return; }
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
    const selected = selectedLayers.includes(hit.id);
    const extend = event.shiftKey && !mode;
    const selection = selected ? selectedLayers : extend ? [...selectedLayers, hit.id] : [hit.id];
    const click = selected && extend ? selectedLayers.filter((id) => id !== hit.id) : selection;
    const origin = mode === "scale" ? nearestCorner(hit.quad, start) : start;
    capture(event, { ...base, start: origin, current: origin, grab: [origin[0] - start[0], origin[1] - start[1]], selection, click,
      layers: layers.filter((layer) => selection.includes(layer.id) && layer.editable), mode: mode ?? "move" });
  };
  const move = (event: PointerEvent) => {
    const gesture = active.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    const next = follow(gesture, event);
    active.current = next;
    if (next.dragged && !gesture.dragged && transforms(next) && !next.layers.some((layer) => layer.space)) {
      void drag.begin({ layers: next.layers, side: Math.max(layout.width, layout.height) * window.devicePixelRatio,
        onUnavailable: () => { if (active.current) paint(active.current); } });
    }
    frame.request(() => paint(next));
  };
  const end = async (event: PointerEvent) => {
    const gesture = active.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    // The release can precede the last pointermove (notably for pen input).
    const final = follow(gesture, event);
    active.current = null;
    if (viewportRef.current?.hasPointerCapture?.(event.pointerId)) viewportRef.current.releasePointerCapture(event.pointerId);
    const cameraMove = final.mode === "camera" && final.dragged ? { command: "engine.batch", params: moveCamera(final) } : null;
    const commit = final.mode === "camera" ? cameraMove : gestureCommit(gestureView(final, scene), { ...scene, selectedLayers, tool, color });
    if (!commit) {
      frame.cancel();
      if (final.mode === "pan") paint(final);
      reset();
      return;
    }
    const token = hold();
    frame.request(() => paint(final));
    try {
      if (await execute(commit.command, commit.params) && final.mode === "draw") setTool("select");
    } finally { release(token); }
  };
  const drop = (event: PointerEvent) => { if (active.current?.pointer === event.pointerId) cancel(); };

  const previewBatch = (batch: CanvasPreviewRequest["batch"]) => preview.request({ comp: comp.id, time, batch });
  const commitLive: ExecuteCommand = async (command, params) => {
    const token = hold();
    try { return await execute(command, params); } finally { release(token); }
  };

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,button")) return;
    if (event.key === "Escape") {
      if (options.playback?.active || !active.current) return;
      event.preventDefault(); event.stopPropagation(); cancel(); return;
    }
    if (active.current) { event.preventDefault(); event.stopPropagation(); return; }
    if (busy || running.get() || releasing.current || textEdit || event.metaKey || event.ctrlKey || event.altKey) return;
    const directions: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction) return;
    if (tool === "camera") {
      event.preventDefault(); event.stopPropagation();
      const reach = CAMERA_KEY_STEP / DEGREES_PER_PIXEL;
      void execute("engine.batch", moveCamera({ start: [0, 0], current: [direction[0] * reach, direction[1] * reach], shift: event.shiftKey, alt: false }));
      return;
    }
    if (!selectedLayers.length) return;
    event.preventDefault(); event.stopPropagation();
    const amount = event.shiftKey ? 10 : 1;
    const moved = layers.filter((layer) => layer.editable && selectedLayers.includes(layer.id));
    const drafts = moved.map((layer) => transformDraft(layer, { mode: "move", start: [0, 0], current: [direction[0] * amount, direction[1] * amount], shift: false }));
    if (drafts.length) void execute("engine.batch", transformBatch(comp.id, time, drafts, "move", selectedLayers, comp.layers));
  };
  return { view, textEdit, dragSurface: drag.surface, previewFrame: preview.frame, previewError: preview.error,
    previewBatch, commitLive, begin, move, end, cancel, drop, keyDown, saveText, openText, openTextAt, previewText: (text: string) => { if (textEdit) previewText(textEdit, text); } };
}
