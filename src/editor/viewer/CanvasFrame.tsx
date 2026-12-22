import { useSyncExternalStore } from "react";
import { CompositionFrame } from "./CompositionFrame";
import type { CanvasFrameProps } from "./types/frame";

export function CanvasFrame({ frame, preview, busy }: CanvasFrameProps) {
  const shown = useSyncExternalStore(preview.subscribe, preview.get) ?? frame;
  return shown ? <CompositionFrame frame={shown} />
    : <div className="canvas-frame-status">{busy ? "Vorschau wird vorbereitet …" : "Keine Vorschau verfügbar"}</div>;
}
