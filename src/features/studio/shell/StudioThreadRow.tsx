import { FileWarning, Film } from "lucide-react";
import { fullTime, shortAge } from "./lib/relative-time";
import { THREAD_STATE_LABELS } from "./lib/thread-state";
import { StudioThreadMenu } from "./StudioThreadMenu";
import { StudioThreadState } from "./StudioThreadState";
import { StudioThreadTitleField } from "./StudioThreadTitleField";
import type { StudioThreadRowProps } from "./types/studio-sidebar";

export function StudioThreadRow({ id, row, state, now, cursor, active, menuOpen, renaming, onFocusRow, onOpen, onMenu, onMenuClosed, onRename, onRenamed, onArchive, onDelete, onNewThread }: StudioThreadRowProps) {
  const { thread, project } = row;
  const missing = Boolean(project?.path) && !project?.exists;
  const age = shortAge(thread.updatedAt, now);
  const note = state && state !== "unread" ? THREAD_STATE_LABELS[state] : age;
  return <div id={id} role="treeitem" aria-level={project ? 1 : 2} aria-setsize={project ? undefined : row.count} aria-posinset={project ? undefined : row.position} aria-selected={active} aria-label={[thread.title, state && THREAD_STATE_LABELS[state], missing && "Projektdatei fehlt", age].filter(Boolean).join(", ")}
    className="studio-tree-row studio-thread-row" data-cursor={cursor || undefined} data-current={active || undefined} data-state={state ?? undefined} data-menu={menuOpen || undefined} data-nested={!project || undefined}
    title={renaming ? undefined : [thread.title, project?.name, fullTime(thread.updatedAt)].filter(Boolean).join("\n")}
    onClick={() => { onFocusRow(); if (!renaming) onOpen(); }} onDoubleClick={() => { if (!renaming) onRename(); }}
    onContextMenu={(event) => { event.preventDefault(); onFocusRow(); onMenu(true); }}>
    {project && !state ? <Film className="studio-tree-icon" aria-hidden="true" /> : <StudioThreadState state={state} />}
    {renaming ? <StudioThreadTitleField title={thread.title} onDone={onRenamed} /> : <>
      <span className="studio-tree-title">{thread.title}</span>
      {missing ? <span className="studio-project-missing"><FileWarning size={12} aria-hidden="true" />Datei fehlt</span> : <span className="studio-thread-note">{note}</span>}
      <span className="studio-tree-actions" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
        <StudioThreadMenu open={menuOpen} reachable={cursor} title={thread.title} archived={thread.archived} onNewThread={project?.path && !missing ? onNewThread : undefined} onMenu={onMenu} onClosed={onMenuClosed} onRename={onRename} onArchive={onArchive} onDelete={onDelete} />
      </span>
    </>}
  </div>;
}
