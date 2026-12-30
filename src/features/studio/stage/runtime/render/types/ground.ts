import type * as THREE from "three";
import type { BeforeSubFrame } from "./picture";

export interface GroundSurface {
  color: string;
  colorTop: string | null;
  reflection: number;
  blur: number;
  shadow: number;
  fade: number;
  catcher: boolean;
}

export interface Ground {
  mesh: THREE.Mesh;
  tint: THREE.Color | null;
  beforeSubFrame: BeforeSubFrame;
  useEnvironment: (name: string) => void;
  dispose: () => void;
}
