import type * as THREE from "three";
import type { Look } from "../types/look";

export interface Finish {
  draw: (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, frame: FinishFrame) => void;
  dispose: () => void;
}

export interface FinishFrame {
  picture: THREE.Texture;
  glow: THREE.Texture | null;
  overlay: THREE.Texture | null;
  look: Look;
  index: number;
  transparent: boolean;
}
