import type { ImageBlock } from "@/features/ai-chat/types/ai-chat";
import type { StudioContext } from "./studio-context";
import type { StudioReference } from "./studio-reference";

export interface StudioDraft extends StudioContext {
  text: string;
  files: string[];
  images: ImageBlock[];
  plan: boolean;
  reference: StudioReference | null;
}
