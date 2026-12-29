import { useSyncExternalStore } from "react";
import { CanvasOverlays } from "./CanvasOverlays";
import { CanvasSelection } from "./CanvasSelection";
import type { CanvasGestureLayerProps } from "./types/canvas";

export function CanvasGestureLayer({ view, layers, selectedLayers, playing, busy, tool, color, width, height, scale, trackPoint, onTransform }: CanvasGestureLayerProps) {
  const current = useSyncExternalStore(view.subscribe, view.get);
  const drafts = current?.drafts ?? [];
  const shown = drafts.length === 0 ? layers : layers.map((layer) => {
    const draft = drafts.find((candidate) => candidate.layer.id === layer.id);
    return draft ? { ...draft.layer, quad: draft.quad, matrix: draft.matrix } : layer;
  });
  const turning = Boolean(current?.gesture.dragged) && (current?.gesture.mode === "orbit" || current?.gesture.mode === "camera");
  return <>
    {!playing && !turning && <CanvasSelection layers={shown} selected={current?.gesture.selection ?? selectedLayers} width={width} height={height} scale={scale}
      busy={tool !== "select" || (busy && !current)} onTransform={onTransform} />}
    <CanvasOverlays gesture={current?.gesture ?? null} tool={tool} color={color} width={width} height={height} guides={current?.guides ?? {}} trackPoint={trackPoint} />
  </>;
}
