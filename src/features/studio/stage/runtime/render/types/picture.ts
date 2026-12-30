import type * as THREE from "three";
import type { Look } from "./look";

export interface CameraView {
  focus: number;
  shift: [number, number];
}

export interface PictureFrame {
  index: number;
  width: number;
  height: number;
  time: number;
  fps: number;
  overlay: THREE.Texture | null;
  look: () => Look;
  view: () => CameraView;
  tint: THREE.Color | null;
  transparent: boolean;
  samples: number;
  update: (time: number) => void;
}

export interface SubFrameContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  seed: number;
  width: number;
  height: number;
}

export type BeforeSubFrame = (context: SubFrameContext) => void;
