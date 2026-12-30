import type * as THREE from "three";

export interface Bloom {
  render: (renderer: THREE.WebGLRenderer, source: THREE.Texture, from: number) => THREE.Texture;
  dispose: () => void;
}
