import { boxFromPoints, drawBox, transformBatch } from "./geometry";
import { transforms } from "./gesture-view";
import type { GestureCommit, GestureCommitContext, GestureView } from "../types/gesture";
import type { TransformDraft } from "../types/scene";

const MIN_SHAPE_SIDE = 3;

function changed({ layer, position, scale, rotation, tilt }: TransformDraft): boolean {
  return tilt !== undefined || rotation !== layer.rotation || position.some((value, axis) => value !== layer.position[axis]) || scale.some((value, axis) => value !== layer.scale[axis]);
}

function select(comp: number, layers: number[]): GestureCommit {
  return { command: "layer.select", params: { comp, layers } };
}

export function gestureCommit({ gesture, drafts }: GestureView, { comp, layers, selectedLayers, time, scale, tool, color }: GestureCommitContext): GestureCommit {
  if (gesture.mode === "pan") return null;
  if (gesture.mode === "draw") {
    const [x, y, width, height] = drawBox(gesture.start, gesture.current, gesture.shift);
    if (!gesture.dragged || width * scale < MIN_SHAPE_SIDE || height * scale < MIN_SHAPE_SIDE) return null;
    return { command: "layer.newShape", params: { comp: comp.id, kind: tool, name: tool === "ellipse" ? "Ellipse" : "Rechteck",
      size: [width, height], position: [x + width / 2, y + height / 2], fill: color } };
  }
  if (gesture.mode === "marquee") {
    const bounds = boxFromPoints([gesture.start, gesture.current]);
    const hits = gesture.dragged ? layers.filter((layer) => {
      if (layer.locked) return false;
      const box = boxFromPoints(layer.quad);
      return box[0] <= bounds[2] && box[2] >= bounds[0] && box[1] <= bounds[3] && box[3] >= bounds[1];
    }).map((layer) => layer.id) : [];
    return select(comp.id, [...new Set([...gesture.selection, ...hits])]);
  }
  if (gesture.dragged && transforms(gesture) && drafts.some(changed)) {
    return { command: "engine.batch", params: transformBatch(comp.id, time, drafts, gesture.mode, gesture.selection, comp.layers) };
  }
  const selection = gesture.dragged ? gesture.selection : gesture.click;
  return selection.join() === selectedLayers.join() ? null : select(comp.id, selection);
}
