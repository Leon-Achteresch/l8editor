import type { AiTarget } from "@/features/ai-chat/types/ai-profile";

export interface StudioAiTarget extends AiTarget {
  recipient: string | null;
}
