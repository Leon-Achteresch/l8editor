import { Archive, ChevronRight } from "lucide-react";
import type { StudioArchiveRowProps } from "./types/studio-sidebar";

export function StudioArchiveRow({ id, row, cursor, onFocusRow, onToggle }: StudioArchiveRowProps) {
  return <div id={id} role="treeitem" aria-level={1} aria-expanded={row.open} aria-selected={false} aria-label={`Archiviert, ${row.count} ${row.count === 1 ? "Chat" : "Chats"}`}
    className="studio-tree-row studio-project-row studio-archive-row" data-cursor={cursor || undefined} onClick={() => { onFocusRow(); onToggle(); }}>
    <Archive className="studio-tree-icon" aria-hidden="true" />
    <span className="studio-tree-title">Archiviert</span>
    <ChevronRight className="studio-tree-chevron" size={12} aria-hidden="true" />
    <span className="studio-tree-count">{row.count}</span>
  </div>;
}
