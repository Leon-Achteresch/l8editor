import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioEvent } from "./studio-run";

export type StudioChildStep = StudioEvent | { type: "started"; asked: ChatMessage } | { type: "ended"; state: "done" | "failed" | "stopped"; error: string | null };

export interface StudioChildEvent {
  parent: string;
  call: string;
  child: string;
  title: string;
  event: StudioChildStep;
}
