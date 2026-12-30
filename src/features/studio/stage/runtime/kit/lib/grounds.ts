import * as THREE from "three";
import { createGround } from "../../render/lib/ground";
import { checkColor } from "../../render/lib/look";
import type { GroundSurface } from "../../render/types/ground";
import { withDefaults } from "../../scene/lib/names";
import type { BackdropOptions, CatcherOptions, FloorOptions } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { describe } from "./describe";

const FRONT = 24;
const HALF_WIDTH = 60;
const WALL_HEIGHT = 50;
const CURVE_STEPS = 32;
const CATCHER_SHADOW = 0.62;

function sweep(y: number, depth: number, radius: number): THREE.BufferGeometry {
  const line: [number, number][] = [[FRONT, y], [-depth + radius, y]];
  for (let step = 1; step <= CURVE_STEPS; step++) {
    const angle = (step / CURVE_STEPS) * (Math.PI / 2);
    line.push([-depth + radius - Math.sin(angle) * radius, y + radius - Math.cos(angle) * radius]);
  }
  line.push([-depth, y + WALL_HEIGHT]);
  const positions = line.flatMap(([z, height]) => [-HALF_WIDTH, height, z, HALF_WIDTH, height, z]);
  const indexes = line.slice(1).flatMap((_, row) => {
    const at = row * 2;
    return [at, at + 1, at + 2, at + 1, at + 3, at + 2];
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indexes);
  geometry.computeVertexNormals();
  return geometry;
}

const plane = (size: number, y: number) => new THREE.PlaneGeometry(size * 2, size * 2).rotateX(-Math.PI / 2).translate(0, y, 0);

export function createGrounds(context: KitContext) {
  function place(geometry: THREE.BufferGeometry, surface: GroundSurface, y: number, kind: string, name: string): THREE.Mesh {
    const ground = createGround(geometry, { ...surface, catcher: surface.catcher || context.transparent }, y);
    context.grounds.push(ground);
    context.scene.add(ground.mesh);
    return describe(ground.mesh, kind, name);
  }

  return {
    backdrop(options?: BackdropOptions) {
      const { color, colorTop, y, depth, radius, reflection, blur, shadow } = withDefaults("kit.backdrop", { color: "#e9e4dc", colorTop: null as string | null, y: 0, depth: 6, radius: 3.5, reflection: 0, blur: 0.4, shadow: 0.72 }, options);
      checkColor("kit.backdrop: color", color);
      if (colorTop) checkColor("kit.backdrop: colorTop", colorTop);
      const size = context.transparent ? FRONT : 0;
      return place(context.transparent ? plane(FRONT, y) : sweep(y, depth, Math.min(radius, depth)), { color, colorTop, reflection, blur, shadow, fade: size, catcher: false }, y, "Hintergrund", "Hintergrund");
    },
    floor(options?: FloorOptions) {
      const { color, y, reflection, blur, shadow, size } = withDefaults("kit.floor", { color: "#15171c", y: 0, reflection: 0.45, blur: 0.3, shadow: 0.7, size: 26 }, options);
      checkColor("kit.floor: color", color);
      return place(plane(size, y), { color, colorTop: null, reflection, blur, shadow, fade: size, catcher: false }, y, "Boden", "Boden");
    },
    shadowCatcher(options?: CatcherOptions) {
      const level = context.track?.ground?.origin[1] ?? 0;
      const { y, strength, size } = withDefaults("kit.shadowCatcher", { y: level, strength: CATCHER_SHADOW, size: 20 }, options);
      return place(plane(size, y), { color: "#000000", colorTop: null, reflection: 0, blur: 0, shadow: strength, fade: size, catcher: true }, y, "Boden", "Schattenfänger");
    },
  };
}
