import type * as THREE from "three";

export interface ScreenPicture {
  texture: THREE.Texture | null;
  text?: string;
}
