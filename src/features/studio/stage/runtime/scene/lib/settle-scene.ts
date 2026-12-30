import * as THREE from "three";

export function castFromBothSides(scene: THREE.Object3D): void {
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    [mesh.material].flat().forEach((material) => { material.shadowSide ??= THREE.DoubleSide; });
  });
}
