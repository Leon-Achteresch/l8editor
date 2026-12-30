import * as THREE from "three";
import { describe } from "./describe";

export function createMesh(geometry: THREE.BufferGeometry, material: THREE.Material, { cast = true, receive = true } = {}): THREE.Mesh {
  if (!(geometry instanceof THREE.BufferGeometry)) throw new Error("kit.mesh braucht zuerst eine Form, etwa new THREE.SphereGeometry(1, 64, 48).");
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

export function namedMesh(geometry: THREE.BufferGeometry, material: THREE.Material, name: string): THREE.Mesh {
  return describe(createMesh(geometry, material), "Form", name);
}

export function standOn<T extends THREE.Object3D>(object: T, y = 0): T {
  const box = new THREE.Box3().setFromObject(object, true);
  if (box.isEmpty()) throw new Error("kit.stand: Das Objekt hat keine Form, die stehen könnte.");
  object.position.y += y - box.min.y;
  object.updateMatrixWorld(true);
  return object;
}
