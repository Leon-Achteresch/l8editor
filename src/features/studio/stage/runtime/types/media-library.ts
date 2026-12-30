import type { StageMedia } from "../../types/stage-messages";

export interface MediaLibrary {
  media: Record<string, StageMedia>;
  embed: (markup: string) => Promise<string>;
}
