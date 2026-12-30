import type * as THREE from "three";
import type { Markup } from "../../html/types/html-surface";
import type { Look, Triple } from "../../render/types/look";
import type { SoundScore } from "../../sound/types/sound";

export type Target = THREE.Object3D | THREE.Vector3 | Triple;

export interface CameraOptions {
  target?: Target;
  fov?: number;
  roll?: number;
  shift?: [number, number];
}

export interface OrbitOptions extends CameraOptions {
  angle?: number;
  height?: number;
  distance?: number;
}

export interface FitOptions extends Omit<CameraOptions, "target"> {
  angle?: number;
  tilt?: number;
  fill?: number;
}

export interface PathOptions extends CameraOptions {
  progress?: number;
}

export interface PlaceOptions extends CameraOptions {
  position?: Triple;
}

export interface ShakeOptions {
  amount?: number;
  speed?: number;
  seed?: number | string;
}

export interface AuthorCamera {
  orbit: (options?: OrbitOptions) => void;
  fit: (object: THREE.Object3D, options?: FitOptions) => void;
  path: (points: Triple[], options?: PathOptions) => void;
  set: (options?: PlaceOptions) => void;
  shake: (options?: ShakeOptions) => void;
  follow: () => void;
  toScreen: (target: Target) => [number, number];
  object: THREE.PerspectiveCamera;
}

export interface AuthorStage {
  look: (options: Partial<Look>) => void;
  add: <T extends THREE.Object3D>(...objects: T[]) => T;
  focus: (target: Target | number | null) => void;
  html: (markup: Markup) => void;
  sound: (compose: (audio: SoundScore) => void) => void;
  camera: AuthorCamera;
  scene: THREE.Scene;
}
