import type { StudioAwayNotice } from "./studio-away-notice";
import type { StudioProblem } from "./studio-problem";
import type { StudioRun } from "./studio-run";
import type { StudioRead, StudioUpdate } from "./studio-state";
import type { StudioThread } from "./studio-thread";

export interface StudioDesk {
  update: StudioUpdate;
  read: StudioRead;
  change: (thread: string, patch: (thread: StudioThread) => Partial<StudioThread>) => void;
  changeRun: (answer: string, patch: Partial<StudioRun>) => void;
  report: (thread: string, problem: StudioProblem) => void;
  tell: (notice: StudioAwayNotice, thread: string) => void;
  save: (thread: string) => Promise<void>;
  saveSoon: (thread: string) => void;
}
