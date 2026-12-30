import type * as THREE from "three";

export type Markup = string | ((time: number) => string);

export interface HtmlSurface {
  texture: THREE.Texture;
  width: number;
  height: number;
  markup: (time: number) => string;
  prepare: (time: number, scale: number) => Promise<void>;
  dispose: () => void;
}
