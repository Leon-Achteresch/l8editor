import type { SubFrame } from "./sampling";
import type * as THREE from "three";
import type { Look } from "../types/look";

export interface StageLighting {
  key: THREE.DirectionalLight;
  sky: THREE.DirectionalLight;
  prepare: (scene: THREE.Scene, look: Look, samples: number) => void;
  aim: (look: Look, part: SubFrame) => void;
  dispose: () => void;
}
