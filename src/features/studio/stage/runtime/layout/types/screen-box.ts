import type * as THREE from "three";

export interface ScreenBox {
  box: [number, number, number, number];
  world: THREE.Box3;
}
