import type { Object3D } from "three";

const KEY = "l8Ground";

export function markGround<T extends Object3D>(object: T): T {
  object.userData[KEY] = true;
  return object;
}

export const isGround = (object: Object3D): boolean => object.userData[KEY] === true;
