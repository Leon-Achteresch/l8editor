import * as THREE from "three";
import { pick, withDefaults } from "../../scene/lib/names";
import type { BarsGroup, BarsOptions, MaterialName } from "../types/kit";
import { describe } from "./describe";
import { materials } from "./materials";
import { createMesh } from "./mesh";
import { slab } from "./shapes";

const SMALLEST = 0.001;

export function createBars(options: BarsOptions): BarsGroup {
  const { values, colors, width, height, depth, gap, radius, material, name } = withDefaults("kit.bars", { values: [] as number[], colors: ["#5b6cff"], width: 5, height: 2.6, depth: 0.5, gap: 0.35, radius: 0.07, material: "satin" as MaterialName, name: "Balken" }, options);
  if (values.length === 0 || values.some((value) => !Number.isFinite(value) || value < 0)) throw new Error("kit.bars braucht values mit Zahlen ab 0, etwa values: [3, 5, 8].");
  const recipe = pick("kit.bars: Das Material", { ...materials }, material);
  const step = width / values.length;
  const wide = step * (1 - Math.min(0.9, Math.max(0, gap)));
  const most = Math.max(...values, SMALLEST);
  const group = describe(new THREE.Group(), "Balken", name);
  const tops: THREE.Object3D[] = [];
  const bars = values.map((value, index) => {
    const tall = Math.max(0.02, (value / most) * height);
    const geometry = slab(wide, tall, depth, Math.min(radius, wide / 2, tall / 2), Math.min(0.03, tall / 3)).translate(0, tall / 2, 0);
    const bar = describe(createMesh(geometry, recipe({ color: colors[index % colors.length] })), "Balken", `${name} ${index + 1}`);
    bar.position.x = (index - (values.length - 1) / 2) * step;
    const top = new THREE.Object3D();
    bar.userData.tall = tall;
    tops.push(top);
    group.add(bar, top);
    return bar;
  });
  const grow = (progress: number | ((index: number) => number)) => bars.forEach((bar, index) => {
    const share = Math.max(SMALLEST, typeof progress === "function" ? progress(index) : progress);
    bar.scale.y = share;
    bar.visible = share > SMALLEST;
    tops[index].position.set(bar.position.x, (bar.userData.tall as number) * share, 0);
  });
  grow(1);
  return Object.assign(group, { bars, tops, grow });
}
