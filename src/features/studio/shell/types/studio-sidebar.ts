import type { RefObject } from "react";
import type { StudioProject, StudioThreadMeta } from "../../types/studio-thread";

export type ThreadState = "waiting" | "running" | "queued" | "failed" | "interrupted" | "unread";

export interface ThreadActivity {
  runningThreadId: string | null;
  waitingThreadIds: string[];
  failedThreadIds: string[];
  interruptedThreadIds: string[];
  queuedThreadIds: string[];
}

export interface ThreadStateMarkProps {
  state: ThreadState | null;
}

export interface ProjectRow {
  kind: "project";
  id: string;
  project: StudioProject;
  open: boolean;
  count: number;
}

export interface ThreadRow {
  kind: "thread";
  id: string;
  parent: string | null;
  project: StudioProject | null;
  gap: boolean;
  thread: StudioThreadMeta;
  position: number;
  count: number;
}

export interface ArchiveRow {
  kind: "archive";
  id: string;
  open: boolean;
  count: number;
}

export type SidebarRow = ProjectRow | ThreadRow | ArchiveRow;

export interface SidebarFilter {
  query: string;
  closed: ReadonlySet<string>;
  archiveOpen: boolean;
}

export interface SidebarRowFrame {
  id: string;
  cursor: boolean;
  onFocusRow: () => void;
}

export interface StudioProjectRowProps extends SidebarRowFrame {
  row: ProjectRow;
  current: boolean;
  onToggle: () => void;
  onNewThread: () => void;
}

export interface StudioArchiveRowProps extends SidebarRowFrame {
  row: ArchiveRow;
  onToggle: () => void;
}

export interface ThreadRowActions {
  onOpen: () => void;
  onMenu: (open: boolean) => void;
  onRename: () => void;
  onRenamed: (title: string | null) => void;
  onArchive: () => void;
  onDelete: () => void;
  onNewThread: () => void;
}

export interface StudioThreadRowProps extends SidebarRowFrame, ThreadRowActions {
  row: ThreadRow;
  state: ThreadState | null;
  now: number;
  active: boolean;
  menuOpen: boolean;
  renaming: boolean;
  onMenuClosed: () => void;
}

export interface StudioThreadMenuProps extends Pick<ThreadRowActions, "onMenu" | "onRename" | "onArchive" | "onDelete"> {
  open: boolean;
  reachable: boolean;
  title: string;
  archived: boolean;
  onNewThread?: () => void;
  onClosed: () => void;
}

export interface StudioThreadTitleFieldProps {
  title: string;
  onDone: (title: string | null) => void;
}

export interface StudioDeleteDialogProps {
  thread: StudioThreadMeta | null;
  onClose: () => void;
  onClosed: () => void;
  onDelete: (id: string) => void;
}

export interface StudioSidebarProps {
  onOpenThread: (id: string) => Promise<void>;
  onNewThread: (project: string | null) => Promise<void>;
}

export interface StudioThreadListProps extends StudioSidebarProps {
  rows: SidebarRow[];
  query: string;
  onToggleProject: (key: string, open: boolean) => void;
  onToggleArchive: () => void;
}

export interface StudioSidebarNoticeProps {
  query: string;
}

export interface ThreadTreeOptions {
  rows: SidebarRow[];
  query: string;
  tree: RefObject<HTMLDivElement | null>;
  activeThreadId: string | null;
  rowId: (id: string) => string;
  onOpen: (id: string) => void;
  onToggle: (row: ProjectRow | ArchiveRow) => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  onMenu: (id: string) => void;
}
