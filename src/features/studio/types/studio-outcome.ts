import type { AgentTurn, ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioVersion } from "./studio-thread";

export interface StudioBehind {
  asked: ChatMessage;
  version: StudioVersion | null;
  problem: string | null;
}

export interface StudioAgentTurn extends AgentTurn {
  background?: StudioBehind | null;
}

export type StudioOutcome = { turn: StudioAgentTurn } | { cause: unknown };
