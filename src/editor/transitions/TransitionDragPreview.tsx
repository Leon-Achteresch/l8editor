import { createPortal } from "react-dom";
import { TRANSITION_NAMES } from "./lib/transition-catalog";
import { transitionIcon } from "./lib/transition-icon";
import type { TransitionDragPreviewProps } from "./types/transition-library";

export function TransitionDragPreview({ drag, direction }: TransitionDragPreviewProps) {
  const Icon = transitionIcon(drag.kind, direction);
  const { target } = drag;
  return createPortal(<div className="transition-drag" aria-hidden="true">
    {target && <span className="transition-drag-target" style={{ left: target.left, top: target.top, width: target.width, height: target.height }} />}
    <span className="transition-drag-chip" style={{ left: drag.x, top: drag.y }}><Icon size={12} />{TRANSITION_NAMES[drag.kind]}</span>
  </div>, document.body);
}
