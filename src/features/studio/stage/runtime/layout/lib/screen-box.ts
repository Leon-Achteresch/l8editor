import * as THREE from "three";

const MOST_POINTS = 4000;
const NEAR = 0.05;

export interface ScreenBox {
  box: [number, number, number, number];
  world: THREE.Box3;
}

function eachPoint(mesh: THREE.Mesh, visit: (point: THREE.Vector3) => void): void {
  const { position } = mesh.geometry.attributes;
  if (!position) return;
  const point = new THREE.Vector3();
  const instanced = mesh as THREE.InstancedMesh;
  if (instanced.isInstancedMesh) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox ?? new THREE.Box3();
    const matrix = new THREE.Matrix4();
    for (let index = 0; index < instanced.count; index++) {
      instanced.getMatrixAt(index, matrix);
      matrix.premultiply(mesh.matrixWorld);
      visit(point.copy(box.min).applyMatrix4(matrix));
      visit(point.copy(box.max).applyMatrix4(matrix));
    }
    return;
  }
  const step = Math.max(1, Math.floor(position.count / MOST_POINTS));
  for (let index = 0; index < position.count; index += step) visit(mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld));
}

export function screenBox(meshes: THREE.Mesh[], camera: THREE.PerspectiveCamera, width: number, height: number): ScreenBox {
  const flat = new THREE.Box2();
  const world = new THREE.Box3();
  const view = new THREE.Vector3();
  meshes.forEach((mesh) => eachPoint(mesh, (point) => {
    world.expandByPoint(point);
    view.copy(point).applyMatrix4(camera.matrixWorldInverse);
    if (view.z > -NEAR) return;
    view.applyMatrix4(camera.projectionMatrix);
    flat.expandByPoint(new THREE.Vector2((view.x + 1) / 2 * width, (1 - view.y) / 2 * height));
  }));
  if (flat.isEmpty()) return { box: [0, 0, 0, 0], world };
  return { box: [flat.min.x, flat.min.y, flat.max.x - flat.min.x, flat.max.y - flat.min.y], world };
}
