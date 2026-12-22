import type { DragCanvasProps } from "./types/drag-layers";

export function DragCanvas({ canvasRef, visible }: DragCanvasProps) {
  return <canvas ref={canvasRef} className="composition-frame drag-canvas" hidden={!visible} aria-hidden="true" />;
}
