import type * as THREE from "three";

export interface Pass<U extends Record<string, THREE.IUniform>> {
  uniforms: U;
  draw: (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) => void;
  dispose: () => void;
}
