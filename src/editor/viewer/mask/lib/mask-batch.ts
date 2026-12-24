import type { CanvasPreviewRequest } from "../../types/preview";
import type { Point } from "../../types/scene";
import type { LayerMask, MaskShape, MaskTarget, PathSpot } from "../types/mask";

function setProperty(label: string, target: MaskTarget, path: string, value: unknown): CanvasPreviewRequest["batch"] {
  return { label, steps: [{ command: "prop.set", params: { ...target, timeBase: "comp", path, value } }] };
}

export function shapeBatch(target: MaskTarget, mask: LayerMask, shape: MaskShape) {
  return setProperty("Edit Mask Path", target, mask.path, { t: "Path", v: shape });
}

export function featherBatch(target: MaskTarget, mask: LayerMask, feather: Point) {
  return setProperty("Edit Mask Feather", target, mask.featherPath, feather);
}

export function deletePointsBatch(layer: number, mask: LayerMask, indexes: number[]): CanvasPreviewRequest["batch"] {
  const vertices = indexes.map((index) => ({ layer, mask: mask.uid, index }));
  return { label: "Delete Mask Vertices", steps: [{ command: "mask.selectVertices", params: { vertices } }, { command: "mask.deleteVertices", params: { vertices } }] };
}

export function insertPointBatch({ comp, layer }: MaskTarget, mask: LayerMask, { segment, t }: PathSpot): CanvasPreviewRequest["batch"] {
  return { label: "Add Vertex", steps: [{ command: "mask.insertVertex", params: { comp, layer, mask: mask.uid, segment, t } }, { command: "mask.selectVertices", params: { vertices: [] } }] };
}
