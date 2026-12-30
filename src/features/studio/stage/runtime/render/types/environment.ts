import type * as THREE from "three";
import type { EnvironmentName } from "../types/look";

export interface EnvironmentBaker {
  texture: (name: EnvironmentName, tint: THREE.Color | null) => THREE.Texture;
  dispose: () => void;
}
