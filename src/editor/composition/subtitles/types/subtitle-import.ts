import type { z } from "zod";
import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { subtitleAnimationSchema } from "../lib/subtitle-animation";
import type { srtPreviewSchema } from "../lib/subtitle-import";

export type SubtitleAnimation = z.infer<typeof subtitleAnimationSchema>;
export type SrtPreview = z.infer<typeof srtPreviewSchema>;
export interface SubtitleImportProps {
  comp: { id: number; name: string; frameRate: number; duration: number };
  generation: number;
  revision: number;
  busy: boolean;
  execute: ExecuteCommand;
}
