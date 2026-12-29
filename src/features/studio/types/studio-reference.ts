import type { ImageBlock } from "@/features/ai-chat/types/ai-chat";

export interface StudioReference {
  text: string;
  image: ImageBlock | null;
}
