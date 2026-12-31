import type { StudioAiTarget } from "./studio-ai-target";
import type { StudioNote } from "./studio-context";
import type { StudioDraft } from "./studio-draft";
import type { StudioProblem } from "./studio-problem";
import type { StudioApprovalRequest, StudioRun } from "./studio-run";
import type { StudioSettings } from "./studio-settings";
import type { StudioBeside } from "./studio-beside";
import type { StudioProject, StudioThread } from "./studio-thread";

export interface StudioData {
  projects: StudioProject[];
  projectsStatus: "loading" | "ready" | "failed";
  projectsError: string | null;
  threads: Readonly<Record<string, StudioThread>>;
  activeThreadId: string | null;
  newThreadProject: string | null;
  loadError: string | null;
  beside: StudioBeside | null;
  runningThreadIds: string[];
  waitingThreadIds: string[];
  failedThreadIds: string[];
  interruptedThreadIds: string[];
  queuedThreadIds: string[];
  draft: StudioDraft;
  drafts: Readonly<Record<string, StudioDraft>>;
  run: StudioRun | null;
  background: Readonly<Record<string, StudioRun>>;
  shortOfMemory: boolean;
  approvals: StudioApprovalRequest[];
  problems: Readonly<Record<string, StudioProblem>>;
  target: StudioAiTarget | null;
  shared: Readonly<Record<string, Readonly<Record<string, number>>>>;
  settings: StudioSettings;
  watching: boolean;
}

export interface StudioThreadActions {
  loadProjects: () => Promise<void>;
  openThread: (id: string) => Promise<void>;
  newThread: (project?: string | null) => void;
  setWatching: (watching: boolean) => void;
  renameThread: (id: string, title: string) => Promise<void>;
  archiveThread: (id: string, archived: boolean) => Promise<void>;
  markThread: (id: string, unread: boolean) => Promise<void>;
  pinThread: (id: string, pinned: boolean) => Promise<void>;
  orderPinned: (ids: string[]) => Promise<void>;
  suggestTitle: (id: string) => Promise<void>;
  readThread: (id: string) => Promise<StudioThread | null>;
  deleteThreads: (ids: string[]) => void;
  openBeside: (id: string) => Promise<void>;
  focusBeside: () => void;
  closeBeside: () => void;
  moveProject: (from: string, to: string) => Promise<void>;
}

export interface StudioDraftActions {
  changeDraft: (patch: Partial<StudioDraft> | ((draft: StudioDraft) => Partial<StudioDraft>), chat?: string) => void;
  addNote: (note: StudioNote, chat?: string) => void;
  updateNote: (note: StudioNote, chat?: string) => void;
  removeNote: (id: string, chat?: string) => void;
}

export interface StudioQueueActions {
  setTarget: (target: StudioAiTarget | null) => void;
  shareTalk: () => void;
  changeSettings: (patch: Partial<StudioSettings>) => void;
  send: () => boolean;
  editQueued: (id: string) => void;
  removeQueued: (id: string) => void;
  moveQueued: (id: string, by: number) => void;
  sendNow: (id: string) => void;
  resumeQueue: (thread?: string) => void;
  stop: () => void;
  stopThread: (id: string) => Promise<void>;
  retry: () => void;
  answerCard: (call: string, content: string) => void;
  answerApproval: (id: string, approve: boolean) => void;
  dismissProblem: () => void;
  continueWithSpeech: (thread: string) => void;
  continueInNewThread: () => void;
  sendWithoutFiles: () => void;
}

export interface StudioVersionActions {
  restoreVersion: (version: string) => Promise<void>;
  forkVersion: (version: string) => Promise<void>;
  forkThread: (id: string) => Promise<void>;
}

export type StudioState = StudioData & StudioThreadActions & StudioDraftActions & StudioQueueActions & StudioVersionActions;

export type StudioChange = Partial<StudioData> | ((state: StudioData) => Partial<StudioData>);

export type StudioUpdate = (change: StudioChange) => void;

export type StudioRead = () => StudioData;
