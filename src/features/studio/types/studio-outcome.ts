import type { AgentTurn } from "@/features/ai-chat/types/ai-chat";

export type StudioOutcome = { turn: AgentTurn } | { cause: unknown };
