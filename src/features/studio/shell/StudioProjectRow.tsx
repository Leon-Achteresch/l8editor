import { ChevronRight, FileWarning, Folder, FolderOpen, Plus } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import type { StudioProjectRowProps } from "./types/studio-sidebar";

export function StudioProjectRow({ id, row, cursor, current, onFocusRow, onToggle, onNewThread }: StudioProjectRowProps) {
  const { project, open, count } = row;
  const Icon = open ? FolderOpen : Folder;
  const missing = project.path !== null && !project.exists;
  return <div id={id} role="treeitem" aria-level={1} aria-expanded={open} aria-selected={current} aria-label={`${project.name}, ${count} ${count === 1 ? "Chat" : "Chats"}${missing ? ", Projektdatei fehlt" : ""}`}
    className="studio-tree-row studio-project-row" data-cursor={cursor || undefined} data-current={current || undefined} title={project.path ?? undefined} onClick={() => { onFocusRow(); onToggle(); }}>
    <Icon className="studio-tree-icon" aria-hidden="true" />
    <span className="studio-tree-title">{project.name}</span>
    <ChevronRight className="studio-tree-chevron" size={12} aria-hidden="true" />
    {missing && <span className="studio-project-missing"><FileWarning size={12} aria-hidden="true" />Datei fehlt</span>}
    {!open && !missing && <span className="studio-tree-count">{count}</span>}
    {project.path !== null && !missing && <span className="studio-tree-actions" onClick={(event) => event.stopPropagation()}>
      <IconButton size="icon-xs" tabIndex={cursor ? 0 : -1} icon={<Plus size={14} />} title={`Neuer Chat in ${project.name}`} tooltip="Neuer Chat im selben Projekt" onClick={onNewThread} />
    </span>}
  </div>;
}
