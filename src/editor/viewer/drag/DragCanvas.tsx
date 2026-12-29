import { useSyncExternalStore } from "react";
import type { DragCanvasProps } from "./types/drag-layers";

export function DragCanvas({ canvasRef, visible, canvasKey }: DragCanvasProps) {
  const shown = useSyncExternalStore(visible.subscribe, visible.get);
  return <canvas key={canvasKey} ref={canvasRef} className="composition-frame drag-canvas" hidden={!shown} aria-hidden="true" />;
}
