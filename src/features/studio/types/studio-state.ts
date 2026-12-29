import type { AiTarget } from "@/features/ai-chat/types/ai-profile";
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
  queuedThreadIds: string[];
  draft: StudioDraft;
  drafts: Readonly<Record<string, StudioDraft>>;
  run: StudioRun | null;
  approval: StudioApprovalRequest | null;
  problems: Readonly<Record<string, StudioProblem>>;
  line: string[];
  pausedThreadIds: string[];
  target: AiTarget | null;
  settings: StudioSettings;
}

export interface StudioThreadActions {
  loadProjects: () => Promise<void>;
  openThread: (id: string) => Promise<void>;
  newThread: (project?: string | null) => void;
  renameThread: (id: string, title: string) => Promise<void>;
  archiveThread: (id: string, archived: boolean) => Promise<void>;
  deleteThread: (id: string) => Promise<void>;
}

export interface StudioDraftActions {
  changeDraft: (patch: Partial<StudioDraft>) => void;
  addNote: (note: StudioNote) => void;
  updateNote: (note: StudioNote) => void;
  removeNote: (id: string) => void;
}

export interface StudioQueueActions {
  setTarget: (target: AiTarget | null) => void;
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
  answerApproval: (approve: boolean) => void;
  dismissProblem: (thread: string) => void;
}

export interface StudioVersionActions {
  restoreVersion: (version: string) => Promise<void>;
  forkVersion: (version: string) => Promise<void>;
}

export type StudioState = StudioData & StudioThreadActions & StudioDraftActions & StudioQueueActions & StudioVersionActions;

export type StudioUpdate = (change: Partial<StudioData> | ((state: StudioState) => Partial<StudioData>)) => void;

export type StudioRead = () => StudioState;
