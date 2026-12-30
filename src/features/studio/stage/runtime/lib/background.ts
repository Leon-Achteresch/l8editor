import * as THREE from "three";
import type { Look } from "../render/types/look";

const STEPS = 256;
const KEPT = 4;

export function createBackground(): (background: Look["background"], transparent: boolean) => THREE.Color | THREE.Texture | null {
  const known = new Map<string, THREE.Color | THREE.Texture>();

  function gradient(top: string, bottom: string): THREE.Texture {
    const [from, to, mixed] = [new THREE.Color(bottom), new THREE.Color(top), new THREE.Color()];
    const data = new Float32Array(STEPS * 4);
    for (let index = 0; index < STEPS; index++) {
      mixed.lerpColors(from, to, index / (STEPS - 1));
      data.set([mixed.r, mixed.g, mixed.b, 1], index * 4);
    }
    const texture = new THREE.DataTexture(data, 1, STEPS, THREE.RGBAFormat, THREE.FloatType);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  function forgetOldest() {
    const [[key, oldest]] = known;
    known.delete(key);
    if (oldest instanceof THREE.Texture) oldest.dispose();
  }

  return (background, transparent) => {
    if (transparent || background === null) return null;
    const key = String(background);
    const made = known.get(key) ?? (Array.isArray(background) ? gradient(background[0], background[1]) : new THREE.Color(background));
    known.delete(key);
    known.set(key, made);
    if (known.size > KEPT) forgetOldest();
    return made;
  };
}
