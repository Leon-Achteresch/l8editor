import * as THREE from "three";
import { presetLook } from "../../render/lib/look";
import type { CameraView } from "../../render/types/picture";
import type { StageState } from "../types/camera-state";

const NEAREST_FOCUS = 0.1;

export function createStageState(): StageState {
  return { look: presetLook("studio"), focus: null, position: new THREE.Vector3(0, 1.2, 9), quaternion: new THREE.Quaternion(), target: new THREE.Vector3(0, 1, 0), fov: 30, shift: [0, 0] };
}

export function copyState(from: StageState, to: StageState): void {
  to.look = from.look;
  to.focus = from.focus;
  to.position.copy(from.position);
  to.quaternion.copy(from.quaternion);
  to.target.copy(from.target);
  to.fov = from.fov;
  to.shift = [...from.shift];
}

export function applyCamera(state: StageState, camera: THREE.PerspectiveCamera): void {
  camera.position.copy(state.position);
  camera.quaternion.copy(state.quaternion);
  camera.fov = state.fov;
}

export function cameraView(state: StageState): CameraView {
  const point = new THREE.Vector3();
  const depth = (place: THREE.Vector3) => {
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quaternion);
    return place.sub(state.position).dot(forward);
  };
  const { focus } = state;
  const distance = typeof focus === "number" ? focus
    : focus instanceof THREE.Vector3 ? depth(point.copy(focus))
      : focus ? depth(new THREE.Box3().setFromObject(focus).getCenter(point))
        : depth(point.copy(state.target));
  return { focus: Math.max(NEAREST_FOCUS, distance), shift: state.shift };
}
