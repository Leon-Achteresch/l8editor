import type * as THREE from "three";

export interface Spot {
  object: THREE.Mesh;
  before: THREE.Vector3[];
}
