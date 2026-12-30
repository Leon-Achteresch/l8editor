import * as THREE from "three";
import { isGround } from "./ground-marker";

interface Spot {
  object: THREE.Mesh;
  before: THREE.Vector3[];
}

const REACH = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]] as const;
const MAX_BLUR = 400;

const isVisibleMesh = (object: THREE.Object3D): object is THREE.Mesh => (object as THREE.Mesh).isMesh === true && !isGround(object);

function spots(mesh: THREE.Mesh, camera: THREE.PerspectiveCamera, width: number, height: number): THREE.Vector3[] {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  const sphere = mesh.geometry.boundingSphere;
  const center = sphere?.center ?? new THREE.Vector3();
  const radius = Math.min(sphere?.radius ?? 0, 1e3);
  return REACH.map(([x, y, z]) => {
    const point = new THREE.Vector3(x, y, z).multiplyScalar(radius).add(center).applyMatrix4(mesh.matrixWorld).project(camera);
    return point.set((point.x * width) / 2, (point.y * height) / 2, point.z);
  });
}

export function motionBlurPixels(scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number, advance: () => void): number {
  const list: Spot[] = [];
  scene.traverseVisible((object) => {
    if (isVisibleMesh(object)) list.push({ object, before: spots(object, camera, width, height) });
  });
  advance();
  let most = 0;
  for (const { object, before } of list) {
    spots(object, camera, width, height).forEach((after, index) => {
      const start = before[index];
      const onScreen = Math.abs(after.x) < width && Math.abs(after.y) < height && after.z < 1 && start.z < 1;
      if (onScreen) most = Math.max(most, Math.hypot(after.x - start.x, after.y - start.y));
    });
  }
  return Math.min(MAX_BLUR, most);
}

export function lensBlurPixels(scene: THREE.Scene, camera: THREE.PerspectiveCamera, height: number, aperture: number, focus: number): number {
  if (aperture <= 0) return 0;
  const perUnit = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const place = new THREE.Vector3();
  let most = 0;
  scene.traverseVisible((object) => {
    if (!isVisibleMesh(object)) return;
    const distance = -place.setFromMatrixPosition(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
    if (distance > camera.near) most = Math.max(most, (aperture * Math.abs(distance - focus) * perUnit) / (distance * focus));
  });
  return Math.min(MAX_BLUR, most * 2);
}
