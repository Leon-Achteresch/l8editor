import { moveDelta, snapMove, transformDraft } from "./geometry";
import type { GestureScene, GestureView } from "../types/gesture";
import type { CanvasGesture, TransformMode } from "../types/scene";

const SNAP_DISTANCE = 6;

export function transforms(gesture: CanvasGesture): gesture is CanvasGesture & { mode: TransformMode } {
  return (gesture.mode === "move" || gesture.mode === "scale" || gesture.mode === "rotate" || gesture.mode === "orbit") && gesture.layers.length > 0;
}

export function gestureView(gesture: CanvasGesture, { comp, layers, scale, snapping }: GestureScene): GestureView {
  if (!gesture.dragged || !transforms(gesture)) return { gesture, drafts: [], guides: {} };
  const { delta, guides } = gesture.mode === "move" && snapping && !gesture.alt
    ? snapMove(gesture, layers, comp.width, comp.height, SNAP_DISTANCE / scale, comp.layers)
    : { delta: moveDelta(gesture), guides: {} };
  return { gesture, guides, drafts: gesture.layers.map((layer) => transformDraft(layer, gesture, delta)) };
}
