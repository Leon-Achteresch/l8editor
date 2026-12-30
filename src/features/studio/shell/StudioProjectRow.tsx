import { ChevronRight, FileWarning, Folder, FolderOpen, Plus } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioProjectMenu } from "./StudioProjectMenu";
import type { StudioProjectRowProps } from "./types/studio-sidebar";

export function StudioProjectRow({ id, row, cursor, current, menuOpen, onFocusRow, onToggle, onNewThread, onMenu, onMenuClosed, first, last, onMove }: StudioProjectRowProps) {
  const { project, open, count } = row;
  const Icon = open ? FolderOpen : Folder;
  const missing = project.path !== null && !project.exists;
  return <div id={id} role="treeitem" aria-level={1} aria-expanded={open} aria-selected={current} aria-label={`${project.name}, ${count} ${count === 1 ? "Chat" : "Chats"}${missing ? ", Projektdatei fehlt" : ""}`}
    className="studio-tree-row studio-project-row" data-row={row.id} data-drag="project" data-cursor={cursor || undefined} data-current={current || undefined} data-menu={menuOpen || undefined} title={project.path ?? undefined} onClick={() => { onFocusRow(); onToggle(); }}
    onContextMenu={(event) => { event.preventDefault(); onFocusRow(); onMenu(true); }}>
    <Icon className="studio-tree-icon" aria-hidden="true" />
    <span className="studio-tree-title">{project.name}</span>
    <ChevronRight className="studio-tree-chevron" size={12} aria-hidden="true" />
    {missing && <span className="studio-project-missing"><FileWarning size={12} aria-hidden="true" />Datei fehlt</span>}
    {!open && !missing && <span className="studio-tree-count">{count}</span>}
    <span className="studio-tree-actions" onClick={(event) => event.stopPropagation()}>
      <StudioProjectMenu open={menuOpen} reachable={cursor} project={project} first={first} last={last} onMenu={onMenu} onMove={onMove} onClosed={onMenuClosed} />
      {project.path !== null && !missing && <IconButton size="icon-xs" tabIndex={cursor ? 0 : -1} icon={<Plus size={14} />} title={`Neuer Chat in ${project.name}`} tooltip="Neuer Chat im selben Projekt" onClick={onNewThread} />}
    </span>
  </div>;
}
