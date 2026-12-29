import { fullTime, shortAge } from "./lib/relative-time";
import { THREAD_STATE_LABELS } from "./lib/thread-state";
import { StudioThreadMenu } from "./StudioThreadMenu";
import { StudioThreadState } from "./StudioThreadState";
import { StudioThreadTitleField } from "./StudioThreadTitleField";
import type { StudioThreadRowProps } from "./types/studio-sidebar";

export function StudioThreadRow({ id, row, state, now, cursor, active, menuOpen, renaming, onFocusRow, onOpen, onMenu, onMenuClosed, onRename, onRenamed, onArchive, onDelete }: StudioThreadRowProps) {
  const { thread } = row;
  const age = shortAge(thread.updatedAt, now);
  const note = state && state !== "unread" ? THREAD_STATE_LABELS[state] : age;
  return <div id={id} role="treeitem" aria-level={2} aria-setsize={row.count} aria-posinset={row.position} aria-selected={active} aria-label={[thread.title, state && THREAD_STATE_LABELS[state], age].filter(Boolean).join(", ")}
    className="studio-tree-row studio-thread-row" data-cursor={cursor || undefined} data-current={active || undefined} data-state={state ?? undefined} data-menu={menuOpen || undefined}
    title={renaming ? undefined : `${thread.title}\n${fullTime(thread.updatedAt)}`}
    onClick={() => { onFocusRow(); if (!renaming) onOpen(); }} onDoubleClick={() => { if (!renaming) onRename(); }}
    onContextMenu={(event) => { event.preventDefault(); onFocusRow(); onMenu(true); }}>
    <StudioThreadState state={state} />
    {renaming ? <StudioThreadTitleField title={thread.title} onDone={onRenamed} /> : <>
      <span className="studio-tree-title">{thread.title}</span>
      <span className="studio-thread-note">{note}</span>
      <span className="studio-tree-actions" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
        <StudioThreadMenu open={menuOpen} reachable={cursor} title={thread.title} archived={thread.archived} onMenu={onMenu} onClosed={onMenuClosed} onRename={onRename} onArchive={onArchive} onDelete={onDelete} />
      </span>
    </>}
  </div>;
}
