import * as THREE from "three";
import type { Look } from "../types/look";
import type { SubFrame } from "./sampling";

const KEY_MAP = 1536;
const SKY_MAP = 768;
const KEY_POWER = 2.6;
const SKY_POWER = 0.75;
const KEY_DISTANCE = 8;
const FALLBACK_SIZE = 2;
const MAX_RADIUS = 40;
const RADIUS_STEP = 0.25;
const SKY_LOWEST = 0.18;
const SOFT_AT = 24;
const KEY_SOFTNESS = 0.045;
const SKY_SOFTNESS = 0.12;
const GOLDEN = 0.618034;

export interface StageLighting {
  key: THREE.DirectionalLight;
  sky: THREE.DirectionalLight;
  prepare: (scene: THREE.Scene, look: Look, samples: number) => void;
  aim: (look: Look, part: SubFrame) => void;
  dispose: () => void;
}

const isCaster = (object: THREE.Object3D): object is THREE.Mesh => (object as THREE.Mesh).isMesh === true && object.castShadow;

export function castersBox(scene: THREE.Scene, box: THREE.Box3): THREE.Box3 {
  box.makeEmpty();
  const part = new THREE.Box3();
  scene.traverseVisible((object) => {
    if (!isCaster(object)) return;
    const instanced = object as THREE.InstancedMesh;
    if (instanced.isInstancedMesh) {
      instanced.computeBoundingBox();
      if (instanced.boundingBox) part.copy(instanced.boundingBox);
    } else {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      if (object.geometry.boundingBox) part.copy(object.geometry.boundingBox);
    }
    if (!part.isEmpty()) box.union(part.applyMatrix4(object.matrixWorld));
  });
  return box;
}

function createLight(size: number): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.04;
  return light;
}

export function createLighting(scene: THREE.Scene): StageLighting {
  const key = createLight(KEY_MAP);
  const sky = createLight(SKY_MAP);
  scene.add(key, key.target, sky, sky.target);
  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  const main = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const softness = { key: 1, sky: 1 };
  let radius = FALLBACK_SIZE;

  function place(light: THREE.DirectionalLight) {
    light.target.position.copy(center);
    light.position.copy(center).addScaledVector(direction.normalize(), radius * 3);
    light.updateMatrixWorld();
    light.target.updateMatrixWorld();
  }

  function fit(light: THREE.DirectionalLight) {
    const { camera } = light.shadow;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = radius * 0.5;
    camera.far = radius * 9;
    camera.updateProjectionMatrix();
  }

  return {
    key,
    sky,
    prepare(target, look, samples) {
      const soften = Math.sqrt(SOFT_AT / Math.max(1, samples));
      castersBox(target, box);
      if (box.isEmpty()) box.set(new THREE.Vector3(-FALLBACK_SIZE, 0, -FALLBACK_SIZE), new THREE.Vector3(FALLBACK_SIZE, FALLBACK_SIZE, FALLBACK_SIZE));
      box.getCenter(center);
      radius = Math.min(MAX_RADIUS, Math.ceil((box.getSize(size).length() / 2 + 0.3) / RADIUS_STEP) * RADIUS_STEP);
      softness.key = ((KEY_SOFTNESS * Math.max(0.3, look.keySize)) / radius) * 0.5 * KEY_MAP * soften;
      softness.sky = (SKY_SOFTNESS / radius) * 0.5 * SKY_MAP * soften;
      fit(key);
      fit(sky);
      key.color.set(look.keyColor);
      key.intensity = KEY_POWER * look.light;
      sky.intensity = SKY_POWER * look.sky;
    },
    aim(look, part) {
      const turn = ((part.seed * GOLDEN) % 1) / 97;
      key.shadow.radius = Math.round(softness.key * 97) / 97 + turn;
      sky.shadow.radius = Math.round(softness.sky * 97) / 97 + turn;
      main.fromArray(look.keyFrom).normalize();
      side.set(0, 1, 0).cross(main);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      up.copy(main).cross(side);
      direction.copy(main).multiplyScalar(KEY_DISTANCE).addScaledVector(side, part.key[0] * look.keySize).addScaledVector(up, part.key[1] * look.keySize);
      place(key);
      const [x, z] = part.sky;
      direction.set(x, Math.sqrt(Math.max(SKY_LOWEST ** 2, 1 - x * x - z * z)), z);
      place(sky);
    },
    dispose() { key.dispose(); sky.dispose(); },
  };
}
