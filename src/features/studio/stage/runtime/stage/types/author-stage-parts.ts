import type * as THREE from "three";
import type { Markup } from "../../html/types/html-surface";
import type { SoundScore } from "../../sound/types/sound";
import type { AuthorCamera } from "../types/author-stage";
import type { StageState } from "../types/camera-state";

export interface StageContext {
  state: StageState;
  scene: THREE.Scene;
  camera: AuthorCamera;
  overlays: Markup[];
  composers: ((audio: SoundScore) => void)[];
  isSettingUp: () => boolean;
}
