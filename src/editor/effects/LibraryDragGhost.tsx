import { createPortal } from "react-dom";
import { libraryIcon } from "./lib/library-icon";
import type { LibraryDragGhostProps } from "./types/library-drag";

const POINTER_GAP = 14;

export function LibraryDragGhost({ drag: { entry, x, y, target, accepted, hint } }: LibraryDragGhostProps) {
  const Icon = libraryIcon(entry);
  return createPortal(<div className="library-drag" data-valid={accepted}>
    {target && <div className="library-drag-target" style={{ transform: `translate(${target.box.left}px, ${target.box.top}px)`, width: target.box.width, height: target.box.height }} />}
    <div className="library-drag-ghost" role="status" style={{ transform: `translate(${x + POINTER_GAP}px, ${y + POINTER_GAP}px)` }}>
      <Icon size={14} aria-hidden="true" /><span><strong>{entry.name}</strong><small>{hint}</small></span>
    </div>
  </div>, document.body);
}
