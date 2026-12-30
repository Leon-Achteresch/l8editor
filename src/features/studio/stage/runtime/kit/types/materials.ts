import type { DetailKind } from "./material-detail";
import type * as THREE from "three";

export interface Recipe {
  options: THREE.MeshPhysicalMaterialParameters;
  detail?: DetailKind;
}
