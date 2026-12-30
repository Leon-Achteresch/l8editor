import type { Object3D } from "three";

const KEY = "l8Kind";

export interface Described {
  kind: string;
  text?: string;
}

export function describe<T extends Object3D>(object: T, kind: string, name: string, text?: string): T {
  object.name = name;
  object.userData[KEY] = text === undefined ? { kind } : { kind, text };
  return object;
}

export const descriptionOf = (object: Object3D): Described | undefined => object.userData[KEY] as Described | undefined;
