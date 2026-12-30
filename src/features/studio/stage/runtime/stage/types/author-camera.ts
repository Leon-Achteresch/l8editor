import type * as THREE from "three";
import type { StageCameraTrack } from "../../../types/stage-messages";
import type { StageState } from "../types/camera-state";

export interface CameraContext {
  state: StageState;
  camera: THREE.PerspectiveCamera;
  time: () => number;
  width: number;
  height: number;
  fps: number;
  track: StageCameraTrack | null;
  restBox: (object: THREE.Object3D) => THREE.Box3;
}
