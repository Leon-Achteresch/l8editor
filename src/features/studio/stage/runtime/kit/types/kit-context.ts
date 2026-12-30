import type { FontLibrary } from "../../html/types/font-library";
import type * as THREE from "three";
import type { StageCameraTrack, StageMedia } from "../../../types/stage-messages";
import type { HtmlSurface, Markup } from "../../html/types/html-surface";
import type { Ground } from "../../render/types/ground";

export interface LiveSource {
  prepare: (time: number) => Promise<void>;
}

export interface KitContext {
  fonts: FontLibrary;
  media: Record<string, StageMedia>;
  scene: THREE.Scene;
  height: number;
  transparent: boolean;
  track: StageCameraTrack | null;
  grounds: Ground[];
  live: LiveSource[];
  createSurface: (label: string, width: number, height: number, markup: Markup) => HtmlSurface;
}
