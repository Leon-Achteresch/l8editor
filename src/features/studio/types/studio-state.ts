import type { StudioAiTarget } from "./studio-ai-target";
import type { StudioNote } from "./studio-context";
import type { StudioDraft } from "./studio-draft";
import type { StudioProblem } from "./studio-problem";
import type { StudioApprovalRequest, StudioRun } from "./studio-run";
import type { StudioSettings } from "./studio-settings";
import type { StudioProject, StudioThread } from "./studio-thread";

export interface StudioData {
  projects: StudioProject[];
  projectsStatus: "loading" | "ready" | "failed";
  projectsError: string | null;
  threads: Readonly<Record<string, StudioThread>>;
  activeThreadId: string | null;
  newThreadProject: string | null;
  loadError: string | null;
  runningThreadId: string | null;
  waitingThreadIds: string[];
  failedThreadIds: string[];
  interruptedThreadIds: string[];
  queuedThreadIds: string[];
  draft: StudioDraft;
  drafts: Readonly<Record<string, StudioDraft>>;
  run: StudioRun | null;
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
  deleteThread: (id: string) => Promise<void>;
  moveProject: (from: string, to: string) => Promise<void>;
}

export interface StudioDraftActions {
  changeDraft: (patch: Partial<StudioDraft>) => void;
  addNote: (note: StudioNote) => void;
  updateNote: (note: StudioNote) => void;
  removeNote: (id: string) => void;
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
  resumeQueue: () => void;
  stop: () => void;
  retry: () => void;
  answerCard: (call: string, content: string) => void;
  answerApproval: (id: string, approve: boolean) => void;
  dismissProblem: () => void;
  continueWithSpeech: () => void;
  continueInNewThread: () => void;
  sendWithoutFiles: () => void;
}

export interface StudioVersionActions {
  restoreVersion: (version: string) => Promise<void>;
  forkVersion: (version: string) => Promise<void>;
}

export type StudioState = StudioData & StudioThreadActions & StudioDraftActions & StudioQueueActions & StudioVersionActions;

export type StudioChange = Partial<StudioData> | ((state: StudioData) => Partial<StudioData>);

export type StudioUpdate = (change: StudioChange) => void;

export type StudioRead = () => StudioData;
