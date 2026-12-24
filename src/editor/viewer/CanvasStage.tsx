import { useSyncExternalStore } from "react";
import type { CanvasStageProps } from "./types/canvas";

export function CanvasStage({ stageRef, layout, pan, hintId, onKeyDown, delegate, children }: CanvasStageProps) {
  const [x, y] = useSyncExternalStore(pan.subscribe, pan.get);
  return <div ref={stageRef} className="canvas-stage" role="region" aria-label="Komposition bearbeiten" aria-describedby={hintId} tabIndex={delegate ? -1 : 0}
    onFocus={(event) => { if (delegate && event.target === event.currentTarget) event.currentTarget.querySelector<SVGElement>(delegate)?.focus(); }}
    style={{ width: layout.width, height: layout.height, left: layout.left + x, top: layout.top + y }} onKeyDown={onKeyDown}>
    {children}
  </div>;
}
