import type { AiConfirmRequest } from "@/features/ai-chat/types/ai-confirm-request";
import type { LiveAnswer, TurnEvent } from "@/features/ai-chat/types/ai-chat";
import type { StudioAiTarget } from "./studio-ai-target";

export type StudioRunPhase = "preparing" | "answering" | "saving" | "restoring";

export interface StudioProgress {
  type: "progress";
  text: string;
  share: number;
}

export type StudioEvent = TurnEvent | StudioProgress;

export interface StudioRun {
  answer: string;
  thread: string;
  message: string | null;
  provider?: StudioAiTarget | null;
  from?: number;
  phase: StudioRunPhase;
  startedAt: number;
  stepStartedAt: number;
  workedUntil: number | null;
  stopping: boolean;
  progress: StudioProgress | null;
  live: LiveAnswer;
}

export interface StudioRunControl {
  stop: () => void;
  hold: () => void;
}

export interface StudioApprovalRequest {
  request: AiConfirmRequest;
  thread: string;
  expiresAt: number;
}
