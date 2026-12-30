import type * as THREE from "three";

export interface MediaTexture {
  texture: THREE.Texture;
  width: number;
  height: number;
}

export interface VideoClock {
  from: number;
  speed: number;
  loop: boolean;
}
