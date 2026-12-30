import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { between, random } from "../../motion/lib/noise";
import type { Triple } from "../../render/types/look";
import { withDefaults } from "../../scene/lib/names";
import type { ConfettiMesh, ConfettiOptions, GridCell, GridMesh, GridOptions } from "../types/kit";
import { describe } from "./describe";
import { materials } from "./materials";

const GRAVITY = 5.5;
const DRAG = 1.5;
const MAX_CONFETTI = 1200;
const MAX_CELLS = 6000;

export function createConfetti(options?: ConfettiOptions): ConfettiMesh {
  const { count, colors, from, spread, power, size, floor, seed } = withDefaults("kit.confetti", { count: 160, colors: ["#ff5a5f", "#ffc23c", "#2ec4b6", "#5b6cff", "#ffffff"], from: [0, 0.5, 0] as Triple, spread: 1, power: 1, size: 0.09, floor: 0 as number | null, seed: "konfetti" as number | string }, options);
  if (!(count >= 1 && count <= MAX_CONFETTI)) throw new Error(`kit.confetti: count geht von 1 bis ${MAX_CONFETTI}.`);
  const paper = materials.satin({ color: "#ffffff", roughness: 0.5, clearcoat: 0.1, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size * 0.62, size * 0.03), paper, count);
  const color = new THREE.Color();
  const flakes = Array.from({ length: count }, (_, index) => {
    mesh.setColorAt(index, color.set(colors[index % colors.length]));
    const turn = random(`${seed}a${index}`) * Math.PI * 2;
    const out = between(`${seed}o${index}`, 0.4, 3.4) * spread;
    return {
      push: new THREE.Vector3(Math.cos(turn) * out, between(`${seed}u${index}`, 5, 10.5) * power, Math.sin(turn) * out * 0.7),
      spin: new THREE.Vector3(between(`${seed}x${index}`, -9, 9), between(`${seed}y${index}`, -7, 7), between(`${seed}z${index}`, -9, 9)),
      sway: random(`${seed}s${index}`) * 6.28,
    };
  });
  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const angles = new THREE.Euler();
  const scale = new THREE.Vector3();
  const play = (time: number) => {
    const t = Math.max(0, time);
    const glide = (1 - Math.exp(-DRAG * t)) / DRAG;
    flakes.forEach(({ push, spin, sway }, index) => {
      place.set(from[0] + push.x * glide + Math.sin(t * 2.4 + sway) * 0.12 * Math.min(1, t), from[1] + (push.y + GRAVITY / DRAG) * glide - (GRAVITY / DRAG) * t, from[2] + push.z * glide);
      const rests = floor !== null && t > 0.2 && place.y < floor + size * 0.03;
      if (rests) place.y = floor + size * 0.03;
      const wild = rests ? 0 : 1;
      angles.set(spin.x * t * wild + (rests ? Math.PI / 2 : 0), spin.y * t * wild, spin.z * t * wild + (rests ? sway : 0));
      mesh.setMatrixAt(index, matrix.compose(place, turn.setFromEuler(angles), scale.setScalar(time > 0 ? 1 : 0.0001)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  play(0);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return Object.assign(describe(mesh, "Konfetti", "Konfetti"), { play }) as ConfettiMesh;
}

export function createGrid(options?: GridOptions): GridMesh {
  const { count, gap, geometry, material, name } = withDefaults("kit.grid", { count: [10, 1, 10] as [number, number, number], gap: 0.5 as number | Triple, geometry: null as THREE.BufferGeometry | null, material: null as THREE.Material | null, name: "Raster" }, options);
  const total = count[0] * count[1] * count[2];
  if (!Number.isInteger(total) || total < 1 || total > MAX_CELLS) throw new Error(`kit.grid: count braucht drei ganze Zahlen, zusammen höchstens ${MAX_CELLS} Teile.`);
  const steps = typeof gap === "number" ? [gap, gap, gap] : gap;
  const mesh = new THREE.InstancedMesh(geometry ?? new RoundedBoxGeometry(0.4, 0.4, 0.4, 4, 0.05), material ?? materials.satin(), total);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const white = new THREE.Color("#ffffff");
  const each = (change: (cell: GridCell) => void) => {
    for (let index = 0; index < total; index++) {
      const column = index % count[0];
      const row = Math.floor(index / count[0]) % count[1];
      const layer = Math.floor(index / (count[0] * count[1]));
      const [x, y, z] = [(column - (count[0] - 1) / 2) * steps[0], (row - (count[1] - 1) / 2) * steps[1], (layer - (count[2] - 1) / 2) * steps[2]];
      const cell: GridCell = { index, column, row, layer, x, y, z, position: new THREE.Vector3(x, y, z), rotation: new THREE.Euler(), scale: new THREE.Vector3(1, 1, 1), color: white.clone() };
      change(cell);
      mesh.setMatrixAt(index, matrix.compose(cell.position, turn.setFromEuler(cell.rotation), cell.scale));
      mesh.setColorAt(index, cell.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  each(() => undefined);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return Object.assign(describe(mesh, "Raster", name), { each }) as GridMesh;
}
