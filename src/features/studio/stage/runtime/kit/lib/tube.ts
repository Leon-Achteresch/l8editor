import * as THREE from "three";
import { clamp } from "../../motion/lib/interpolate";
import type { Triple } from "../../render/types/look";
import { withDefaults } from "../../scene/lib/names";
import type { TubeMesh, TubeOptions } from "../types/kit";
import { describe } from "./describe";
import { materials } from "./materials";
import { createMesh } from "./mesh";

const STEPS_PER_UNIT = 28;
const MAX_STEPS = 900;
const SIDES = 24;

export function createTube(points: Triple[], options?: TubeOptions): TubeMesh {
  if (!Array.isArray(points) || points.length < 2) throw new Error("kit.tube braucht mindestens zwei Punkte, etwa [[-2, 0, 0], [0, 1, 0], [2, 0, 0]].");
  const { radius, material, closed, smooth, name } = withDefaults("kit.tube", { radius: 0.06, material: null as THREE.Material | null, closed: false, smooth: true, name: "Linie" }, options);
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)), closed, "catmullrom", smooth ? 0.5 : 0);
  const steps = Math.min(MAX_STEPS, Math.max(24, Math.round(curve.getLength() * STEPS_PER_UNIT)));
  const geometry = new THREE.TubeGeometry(curve, steps, radius, SIDES, closed);
  const mesh = describe(createMesh(geometry, material ?? materials.satin()), "Linie", name);
  const caps = closed ? [] : [0, 1].map(() => createMesh(new THREE.SphereGeometry(radius, SIDES, 16), mesh.material as THREE.Material));
  if (caps.length > 0) mesh.add(...caps);
  const perStep = SIDES * 6;
  const at = (progress: number) => curve.getPointAt(clamp(progress));
  const grow = (progress: number, from = 0) => {
    const [first, last] = [Math.round(clamp(from) * steps), Math.round(clamp(progress) * steps)];
    geometry.setDrawRange(first * perStep, Math.max(0, last - first) * perStep);
    caps.forEach((cap, index) => {
      cap.visible = last > first;
      cap.position.copy(at((index === 0 ? first : last) / steps));
    });
  };
  grow(1);
  return Object.assign(mesh, { grow, at }) as TubeMesh;
}
