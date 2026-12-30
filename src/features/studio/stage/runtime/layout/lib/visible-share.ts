import * as THREE from "three";
import type { LayoutEntry, LayoutView } from "../types/layout";

const SIDE = 384;
const WIDER = 2;
const SEE_THROUGH = 0.5;

const isSeeThrough = (mesh: THREE.Mesh) => [mesh.material].flat().every((material) => {
  const glass = (material as THREE.MeshPhysicalMaterial).transmission ?? 0;
  return glass > SEE_THROUGH || (material.transparent && material.opacity < SEE_THROUGH);
});

export function visibleShares(entries: LayoutEntry[], { scene, camera, renderer, width, height }: LayoutView): number[] {
  const scale = SIDE / Math.max(width, height);
  const [w, h] = [Math.max(8, Math.round(width * scale)), Math.max(8, Math.round(height * scale))];
  const [wide, tall] = [w * WIDER, h * WIDER];
  const target = new THREE.WebGLRenderTarget(wide, tall, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const open = camera.clone();
  open.matrixAutoUpdate = false;
  open.matrixWorldInverse.copy(camera.matrixWorldInverse);
  open.projectionMatrix.copy(new THREE.Matrix4().makeScale(1 / WIDER, 1 / WIDER, 1)).multiply(camera.projectionMatrix);
  open.projectionMatrixInverse.copy(open.projectionMatrix).invert();
  const materials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const visible = new Map<THREE.Object3D, boolean>();
  const paint = (number: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(number / 255, 0, 0), side: THREE.DoubleSide, fog: false, toneMapped: false });
  const blank = paint(0);
  const paints = entries.map((_, index) => paint(1 + (index % 254)));
  const { background, environment } = scene;
  const { autoUpdate, needsUpdate } = renderer.shadowMap;
  const pixels = new Uint8Array(wide * tall * 4);
  const [left, bottom] = [Math.floor((wide - w) / 2), Math.floor((tall - h) / 2)];

  const count = (number: number, onlyFrame: boolean) => {
    let found = 0;
    const [fromX, toX, fromY, toY] = onlyFrame ? [left, left + w, bottom, bottom + h] : [0, wide, 0, tall];
    for (let y = fromY; y < toY; y++) for (let x = fromX; x < toX; x++) if (pixels[(y * wide + x) * 4] === number) found += 1;
    return found;
  };
  const draw = () => {
    renderer.setRenderTarget(target);
    renderer.autoClear = true;
    renderer.render(scene, open);
    renderer.readRenderTargetPixels(target, 0, 0, wide, tall, pixels);
  };

  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    materials.set(mesh, mesh.material);
    visible.set(mesh, mesh.visible);
    mesh.material = blank;
  });
  entries.forEach((entry, index) => entry.meshes.forEach((mesh) => { mesh.material = paints[index]; }));
  scene.background = null;
  scene.environment = null;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = false;

  const seeThrough = entries.map((entry) => entry.meshes.every((mesh) => isSeeThrough({ material: materials.get(mesh) } as THREE.Mesh)));
  const show = (test: (mesh: THREE.Mesh) => boolean) => materials.forEach((_, mesh) => { mesh.visible = (visible.get(mesh) ?? true) && test(mesh); });
  const glass = new Set(entries.filter((_, index) => seeThrough[index]).flatMap((entry) => entry.meshes));
  show((mesh) => !glass.has(mesh));
  draw();
  const seen = entries.map((_, index) => (seeThrough[index] ? 0 : count(1 + (index % 254), true)));
  entries.forEach((entry, index) => {
    if (!seeThrough[index]) return;
    const own = new Set(entry.meshes);
    show((mesh) => own.has(mesh) || !glass.has(mesh));
    draw();
    seen[index] = count(1 + (index % 254), true);
  });
  const shares = entries.map((entry, index) => {
    const own = new Set(entry.meshes);
    show((mesh) => own.has(mesh));
    draw();
    const all = count(1 + (index % 254), false);
    return all > 0 ? Math.min(1, seen[index] / all) : 0;
  });

  materials.forEach((material, mesh) => {
    mesh.material = material;
    mesh.visible = visible.get(mesh) ?? true;
  });
  scene.background = background;
  scene.environment = environment;
  renderer.shadowMap.autoUpdate = autoUpdate;
  renderer.shadowMap.needsUpdate = needsUpdate;
  [blank, ...paints].forEach((material) => material.dispose());
  target.dispose();
  return shares;
}
