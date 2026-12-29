import type { AiConfirmRequest } from "@/features/ai-chat/types/ai-confirm-request";
import type { LiveAnswer } from "@/features/ai-chat/types/ai-chat";

export type StudioRunPhase = "preparing" | "answering" | "saving" | "restoring";

export interface StudioRun {
  answer: string;
  thread: string;
  message: string | null;
  phase: StudioRunPhase;
  startedAt: number;
  stepStartedAt: number;
  workedUntil: number | null;
  stopping: boolean;
  live: LiveAnswer;
}

export interface StudioApprovalRequest {
  request: AiConfirmRequest;
  thread: string;
  expiresAt: number;
}
