import type * as THREE from "three";
import type { BeforeSubFrame, PictureFrame } from "../types/picture";
import type { createBloom } from "../lib/bloom";

export interface Buffers {
  width: number;
  height: number;
  part: THREE.WebGLRenderTarget;
  sum: THREE.WebGLRenderTarget;
  result: THREE.WebGLRenderTarget;
  bloom: ReturnType<typeof createBloom>;
}

export interface Picture {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  beforeSubFrame: BeforeSubFrame[];
  render: (frame: PictureFrame) => () => Promise<ArrayBuffer>;
  lastSamples: () => number;
  dispose: () => void;
}
