import type * as THREE from "three";
import type { SubFrameContext } from "../types/picture";

export interface Mirror {
  result: () => THREE.WebGLRenderTarget | null;
  render: (context: SubFrameContext, level: number, hidden: THREE.Object3D) => void;
  dispose: () => void;
}
