import { createPortal } from "react-dom";
import type { TimelineToolsProps } from "./types/timeline-tools";

export function TimelineTools({ slot, active, children }: TimelineToolsProps) {
  const tools = <div className="layer-timeline-tools" hidden={!active} inert={!active}>{children}</div>;
  if (slot === undefined) return <div className="studio-panel-bar" data-edge="top">{tools}</div>;
  return slot && createPortal(tools, slot);
}
