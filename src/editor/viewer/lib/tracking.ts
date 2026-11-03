import { applyMatrix, inverseMatrix } from "./geometry";
import type { CanvasTrackingOptions, TrackingPick } from "../types/tracking";

export function trackingSources(comp: CanvasTrackingOptions["comp"], layers: CanvasTrackingOptions["layers"], target?: number) {
  return layers.filter((layer) => layer.id !== target && !layer.locked && comp.layers.some((item) => item.id === layer.id && ["Footage", "Composition"].includes(item.type)));
}

export function trackingBatch(comp: number, time: number, end: number, pick: TrackingPick, featureSize: number) {
  const inverse = inverseMatrix(pick.source.matrix);
  if (!inverse) throw new Error("Die Videoebene hat keine umkehrbare Transformation.");
  const center = applyMatrix(inverse, pick.point);
  const target = applyMatrix(inverse, applyMatrix(pick.target.matrix, [pick.target.anchor[0], pick.target.anchor[1]]));
  const base = { comp, layer: pick.source.id, tracker: "$1.tracker" };
  return { label: "Follow Motion", steps: [
    { command: "track.new", params: { comp, layer: pick.source.id, target: pick.target.id, kind: "transform", position: true, rotation: false, scale: false } },
    { command: "track.setPoint", params: { ...base, point: 1, time, center, featureSize: [featureSize, featureSize], searchSize: [featureSize * 3, featureSize * 3], attachOffset: [target[0] - center[0], target[1] - center[1]] } },
    { command: "track.options", params: { ...base, subpixel: true, action: "stop", threshold: 70 } },
    { command: "track.analyze", params: { ...base, start: time, end, direction: "forward", wait: true } },
    { command: "track.apply", params: { ...base, dimensions: "xy" } },
    { command: "time.set", params: { time } },
    { command: "layer.select", params: { comp, layers: [pick.target.id] } },
  ] };
}
