export type VoicePhase = "idle" | "asking" | "listening" | "recognising" | "model";
export type VoiceGoal = "text" | "send";
export type VoiceRetry = "speak" | "recognise";

export interface VoiceProblem {
  message: string;
  retry: VoiceRetry;
}

export interface VoiceState {
  phase: VoicePhase;
  draft: string | null;
  stream: MediaStream | null;
  startedAt: number;
  problem: VoiceProblem | null;
  sendWanted: boolean;
}

export interface VoiceSession {
  id: string;
  draft: string;
  goal: VoiceGoal;
  full: boolean;
  stream: MediaStream | null;
  recorder: MediaRecorder | null;
  limit: ReturnType<typeof setTimeout> | undefined;
  wav: Uint8Array | null;
}
