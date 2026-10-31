import { useState } from "react";
import { hitLayer } from "../lib/geometry";
import { trackingBatch, trackingSources } from "../lib/tracking";
import type { CanvasTrackingOptions, TrackingPick } from "../types/tracking";
import type { Point } from "../types/scene";

export function useCanvasTracking({ comp, layers, selected, time, execute }: CanvasTrackingOptions) {
  const [pick, setPick] = useState<TrackingPick | null>(null);
  const target = selected.length === 1 ? layers.find((layer) => layer.id === selected[0] && layer.editable) : undefined;
  const sources = trackingSources(comp, layers, target?.id);
  const canTrack = Boolean(target && sources.length);
  const choosePoint = (point: Point) => {
    const source = hitLayer(sources, point, []);
    if (source && target) setPick({ source, target, point });
  };
  const source = comp.layers.find((layer) => layer.id === pick?.source.id);
  const end = Math.min(comp.duration, source?.out ?? comp.duration) - 1 / comp.frameRate;
  const track = async (featureSize: number) => {
    if (!pick || time >= end || !Number.isFinite(featureSize) || featureSize < 8 || featureSize > 256) return false;
    const success = await execute("engine.batch", trackingBatch(comp.id, time, end, pick, featureSize));
    if (success) setPick(null);
    return success;
  };
  return { pick, canTrack, choosePoint, end, track, cancel: () => setPick(null) };
}
