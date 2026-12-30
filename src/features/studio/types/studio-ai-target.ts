import type { AiTarget } from "@/features/ai-chat/types/ai-profile";

export interface StudioRecipient {
  key: string;
  name: string;
}

export interface StudioAiTarget extends AiTarget {
  address: string | null;
  recipient: StudioRecipient | null;
}
