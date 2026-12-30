import type * as THREE from "three";

export interface LayoutEntry {
  root: THREE.Object3D;
  name: string;
  kind: string;
  text?: string;
  meshes: THREE.Mesh[];
}

export interface LayoutView {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  width: number;
  height: number;
}
