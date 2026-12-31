import type { KeyboardEvent, MouseEvent, PointerEvent, RefObject } from "react";
import type { StudioFound } from "../../types/studio-found";
import type { StudioProject, StudioThreadMeta } from "../../types/studio-thread";
import type { ThreadSort } from "./thread-list";

export type ThreadState = "waiting" | "running" | "queued" | "failed" | "interrupted" | "unread";

export interface ThreadActivity {
  runningThreadIds: string[];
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
  label?: string;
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
  level: number;
  agents: number;
  open: boolean;
  label?: string;
}

export interface ArchiveRow {
  kind: "archive";
  id: string;
  open: boolean;
  count: number;
  label?: string;
}

export interface FoundRow {
  kind: "found";
  id: string;
  thread: StudioThreadMeta;
  position: number;
  excerpt: string;
  label?: string;
}

export type SidebarRow = ProjectRow | ThreadRow | ArchiveRow | FoundRow;

export interface SidebarFilter {
  query: string;
  closed: ReadonlySet<string>;
  archiveOpen: boolean;
  sort: ThreadSort;
  projectOrder: readonly string[];
  unfolded: (thread: string) => boolean;
  found: readonly StudioFound[];
}

export interface SidebarRowFrame {
  id: string;
  cursor: boolean;
  onFocusRow: () => void;
}

export interface StudioProjectRowProps extends SidebarRowFrame {
  row: ProjectRow;
  current: boolean;
  menuOpen: boolean;
  onToggle: () => void;
  onNewThread: () => void;
  onMenu: (open: boolean) => void;
  onMenuClosed: () => void;
  first: boolean;
  last: boolean;
  onMove: (by: 1 | -1) => void;
}

export interface StudioProjectMenuProps {
  first: boolean;
  last: boolean;
  open: boolean;
  reachable: boolean;
  project: StudioProject;
  onMenu: (open: boolean) => void;
  onMove: (by: 1 | -1) => void;
  onClosed: () => void;
}

export interface StudioArchiveRowProps extends SidebarRowFrame {
  row: ArchiveRow;
  onToggle: () => void;
}

export interface StudioFoundRowProps extends SidebarRowFrame {
  row: FoundRow;
  query: string;
  now: number;
  onOpen: () => void;
}

export interface StudioThreadRowProps extends SidebarRowFrame {
  row: ThreadRow;
  state: ThreadState | null;
  now: number;
  active: boolean;
  beside: boolean;
  selected: boolean;
  chosen: string[];
  menuOpen: boolean;
  renaming: boolean;
  actions: ThreadActions;
  onPick: (event: MouseEvent) => void;
  onToggle: () => void;
  onMenu: (open: boolean) => void;
  onMenuClosed: () => void;
  onRenamed: (title: string | null) => void;
}

export interface ThreadActions {
  rename: (id: string) => void;
  openBeside: (id: string) => void;
  newThread: (project: string | null) => void;
  pin: (ids: string[], pinned: boolean) => void;
  mark: (ids: string[], unread: boolean) => void;
  archive: (ids: string[], archived: boolean) => void;
  remove: (ids: string[]) => void;
  suggestTitle: (id: string) => void;
  fork: (id: string) => void;
  copy: (id: string) => void;
  showFolder: (path: string) => void;
  stop: (id: string) => void;
}

export interface StudioThreadMenuProps {
  open: boolean;
  reachable: boolean;
  running: boolean;
  thread: StudioThreadMeta;
  project: StudioProject | null;
  active: boolean;
  chosen: string[];
  actions: ThreadActions;
  onMenu: (open: boolean) => void;
  onClosed: () => void;
}

export type StudioThreadMenuItemsProps = Pick<StudioThreadMenuProps, "running" | "thread" | "project" | "active" | "actions">;

export interface StudioChosenMenuItemsProps {
  chosen: string[];
  actions: ThreadActions;
}

export interface StudioListMenuProps {
  projects: string[];
}

export interface ThreadSelection {
  chosen: ReadonlySet<string>;
  toggle: (id: string) => void;
  extendTo: (id: string) => void;
  chooseAll: () => void;
  clear: () => void;
}

export interface RowDragOptions {
  onDrop: (id: string, target: string, after: boolean) => void;
}

export interface RowDrag {
  id: string;
  target: string | null;
  after: boolean;
}

export interface RowDragHandlers {
  onPointerDown: (event: PointerEvent) => void;
  onClickCapture: (event: MouseEvent) => void;
}

export interface StudioThreadTitleProps {
  withProject?: boolean;
}

export interface StudioThreadTitleFieldProps {
  title: string;
  onDone: (title: string | null) => void;
}

export interface StudioSidebarProps {
  onOpenThread: (id: string) => Promise<void>;
  onNewThread: (project: string | null) => Promise<void>;
  onOpenBeside: (id: string) => Promise<void>;
}

export interface StudioThreadListProps extends StudioSidebarProps {
  rows: SidebarRow[];
  query: string;
  onToggleProject: (key: string, open: boolean) => void;
  onToggleArchive: () => void;
  onToggleAgents: (id: string, open: boolean) => void;
}

export interface StudioSidebarNoticeProps {
  query: string;
  searching: boolean;
}

export interface ThreadTreeOptions {
  rows: SidebarRow[];
  query: string;
  tree: RefObject<HTMLDivElement | null>;
  activeThreadId: string | null;
  rowId: (id: string) => string;
  selection: ThreadSelection;
  onOpen: (row: ThreadRow | FoundRow) => void;
  onToggle: (row: Exclude<SidebarRow, FoundRow>) => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  onMenu: (id: string) => void;
  onMove: (row: SidebarRow, by: 1 | -1) => void;
}

export type TreeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => void;
