import type { CanvasPreviewRequest } from "../../types/preview";
import type { LayerMask, MaskShape, MaskTarget } from "../types/mask";

function setProperty(label: string, target: MaskTarget, path: string, value: unknown): CanvasPreviewRequest["batch"] {
  return { label, steps: [{ command: "prop.set", params: { ...target, timeBase: "comp", path, value } }] };
}

export function shapeBatch(target: MaskTarget, mask: LayerMask, shape: MaskShape) {
  return setProperty("Edit Mask Path", target, mask.path, { t: "Path", v: shape });
}

export function featherBatch(target: MaskTarget, mask: LayerMask, feather: number) {
  return setProperty("Edit Mask Feather", target, mask.featherPath, [feather, feather]);
}

export function deletePointsBatch(layer: number, mask: LayerMask, indexes: number[]): CanvasPreviewRequest["batch"] {
  const vertices = indexes.map((index) => ({ layer, mask: mask.uid, index }));
  return { label: "Delete Mask Vertices", steps: [{ command: "mask.selectVertices", params: { vertices } }, { command: "mask.deleteVertices", params: { vertices } }] };
}
