import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { strictNames, withDefaults } from "../../scene/lib/names";
import type { BoxOptions, Kit } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { createBars } from "./bars";
import { createConfetti, createGrid } from "./crowds";
import { createGrounds } from "./grounds";
import { createLaptop } from "./laptop";
import { materials } from "./materials";
import { namedMesh, standOn } from "./mesh";
import { createModel } from "./model";
import { createPanels } from "./panels";
import { createPhone } from "./phone";
import { createPictures } from "./pictures";
import { createSvg } from "./svg";
import { createText } from "./text";
import { createTube } from "./tube";

const SPHERE_STEPS = [72, 48] as const;

export function createKit(context: KitContext): Kit {
  return strictNames<Kit>({
    material: materials,
    text: createText(context),
    mesh: (geometry, material = materials.clay(), name = "Form") => namedMesh(geometry, material, name),
    roundedBox(width, height, depth, options?: BoxOptions) {
      const smallest = Math.min(width, height, depth);
      const { radius, material, name } = withDefaults("kit.roundedBox", { radius: smallest * 0.14, material: null as THREE.Material | null, name: "Quader" }, options);
      return namedMesh(new RoundedBoxGeometry(width, height, depth, 6, Math.min(radius, smallest * 0.499)), material ?? materials.clay(), name);
    },
    sphere(radius, options) {
      const { material, name } = withDefaults("kit.sphere", { material: null as THREE.Material | null, name: "Kugel" }, options);
      return namedMesh(new THREE.SphereGeometry(radius, ...SPHERE_STEPS), material ?? materials.satin(), name);
    },
    tube: createTube,
    stand: standOn,
    ...createGrounds(context),
    screen: (width, height, markup) => context.createSurface("kit.screen", width, height, markup),
    phone: createPhone(context),
    laptop: createLaptop(context),
    ...createPanels(context),
    svg: createSvg,
    ...createPictures(context),
    model: createModel,
    confetti: createConfetti,
    grid: createGrid,
    bars: createBars,
  }, "kit");
}
