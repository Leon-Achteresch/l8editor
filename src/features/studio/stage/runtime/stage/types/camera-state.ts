import type * as THREE from "three";
import type { Look } from "../../render/types/look";

export interface StageState {
  look: Look;
  focus: THREE.Object3D | THREE.Vector3 | number | null;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  target: THREE.Vector3;
  fov: number;
  shift: [number, number];
}
