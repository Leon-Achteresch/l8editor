import { ChevronRight, FileWarning, Film, Pin } from "lucide-react";
import { fullTime, shortAge } from "./lib/relative-time";
import { THREAD_STATE_LABELS } from "./lib/thread-state";
import { StudioThreadMenu } from "./StudioThreadMenu";
import { StudioThreadState } from "./StudioThreadState";
import { StudioThreadTitleField } from "./StudioThreadTitleField";
import type { StudioThreadRowProps } from "./types/studio-sidebar";

export function StudioThreadRow({ id, row, state, now, cursor, active, beside, selected, chosen, menuOpen, renaming, actions, onFocusRow, onPick, onToggle, onMenu, onMenuClosed, onRenamed }: StudioThreadRowProps) {
  const { thread, project, level, agents, open } = row;
  const missing = Boolean(project?.path) && !project?.exists;
  const age = shortAge(thread.updatedAt, now);
  const note = state && state !== "unread" ? THREAD_STATE_LABELS[state] : age;
  const Icon = thread.pinned && !thread.archived ? Pin : Film;
  const helpers = agents > 0 && `${agents} ${agents === 1 ? "Subagent" : "Subagenten"}`;
  return <div id={id} role="treeitem" aria-level={level} aria-setsize={row.count} aria-posinset={row.position} aria-expanded={agents > 0 ? open : undefined} aria-selected={selected} aria-current={active || undefined}
    aria-label={[thread.title, state && THREAD_STATE_LABELS[state], helpers, missing && "Projektdatei fehlt", age].filter(Boolean).join(", ")}
    className="studio-tree-row studio-thread-row" data-row={thread.id} data-drag={thread.pinned && level === 1 ? "pinned" : undefined} data-cursor={cursor || undefined} data-current={active || undefined} data-beside={beside || undefined} data-chosen={(selected && chosen.length > 0) || undefined} data-state={state ?? undefined} data-menu={menuOpen || undefined} data-level={level} data-agent={thread.parent ? "" : undefined}
    title={renaming ? undefined : [thread.title, project?.name, fullTime(thread.updatedAt)].filter(Boolean).join("\n")}
    onClick={(event) => { onFocusRow(); if (!renaming) onPick(event); }} onDoubleClick={(event) => { if (!renaming && !event.ctrlKey && !event.metaKey && !event.shiftKey) actions.rename(thread.id); }}
    onContextMenu={(event) => { event.preventDefault(); onFocusRow(); onMenu(true); }}>
    {project && !state ? <Icon className="studio-tree-icon" aria-hidden="true" /> : <StudioThreadState state={state} />}
    {renaming ? <StudioThreadTitleField title={thread.title} onDone={onRenamed} /> : <>
      <span className="studio-tree-title">{thread.title}</span>
      {agents > 0 && <span className="studio-tree-agents" onClick={(event) => { event.stopPropagation(); onFocusRow(); onToggle(); }} onDoubleClick={(event) => event.stopPropagation()}>{agents}<ChevronRight size={12} aria-hidden="true" /></span>}
      {missing ? <span className="studio-project-missing"><FileWarning size={12} aria-hidden="true" />Datei fehlt</span> : <span className="studio-thread-note">{note}</span>}
      <span className="studio-tree-actions" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
        <StudioThreadMenu open={menuOpen} reachable={cursor} running={state === "running" || state === "waiting"} thread={thread} project={project} active={active || beside} chosen={chosen} actions={actions} onMenu={onMenu} onClosed={onMenuClosed} />
      </span>
    </>}
  </div>;
}
