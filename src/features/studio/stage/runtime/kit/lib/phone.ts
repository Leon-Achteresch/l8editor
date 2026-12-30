import * as THREE from "three";
import { withDefaults } from "../../scene/lib/names";
import type { PhoneOptions, ScreenSource } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { describe } from "./describe";
import { materials } from "./materials";
import { createMesh } from "./mesh";
import { screenMaterial, screenPicture } from "./screens";
import { flatPanel, slab } from "./shapes";

const SCREEN = { width: 390, height: 844 };
const RATIO = 0.4835;
const LENS_COUNT = 3;

export function createPhone(context: KitContext) {
  return async (options?: PhoneOptions): Promise<THREE.Group> => {
    const { screen, color, height, name } = withDefaults("kit.phone", { screen: undefined as ScreenSource | undefined, color: "#2a2c31", height: 3, name: "Handy" }, options);
    const width = height * RATIO;
    const depth = height * 0.052;
    const corner = width * 0.17;
    const front = depth / 2;
    const picture = await screenPicture(context, "kit.phone", screen, SCREEN.width, SCREEN.height);
    const group = describe(new THREE.Group(), "Handy", name, picture.text);
    const frame = createMesh(slab(width, height, depth, corner, height * 0.007), materials.brushed({ color, roughness: 0.3, detail: 0 }));
    const glass = createMesh(flatPanel(width * 0.978, height * 0.99, corner * 0.96), materials.gloss({ color: "#050507", roughness: 0.14 }), { cast: false });
    glass.position.z = front + height * 0.0004;
    const display = createMesh(flatPanel(width * 0.936, height * 0.969, corner * 0.84), screenMaterial(picture.texture), { cast: false });
    display.position.z = front + height * 0.0012;
    display.name = "Bildschirm";
    const island = createMesh(flatPanel(width * 0.27, height * 0.026, height * 0.013), new THREE.MeshPhysicalMaterial({ color: "#020203", roughness: 0.22 }), { cast: false });
    island.position.set(0, height * 0.4535, front + height * 0.002);
    const back = createMesh(flatPanel(width * 0.978, height * 0.99, corner * 0.96), materials.satin({ color, roughness: 0.42 }), { cast: false });
    back.rotation.y = Math.PI;
    back.position.z = -front - height * 0.0004;
    group.add(frame, glass, display, island, back);
    const bump = createMesh(slab(width * 0.44, width * 0.46, depth * 0.34, width * 0.12, depth * 0.08), materials.satin({ color, roughness: 0.3 }));
    bump.position.set(width * 0.22, height * 0.5 - width * 0.31, -front - depth * 0.12);
    group.add(bump);
    for (let index = 0; index < LENS_COUNT; index++) {
      const lens = createMesh(new THREE.CylinderGeometry(width * 0.083, width * 0.083, depth * 0.24, 48).rotateX(Math.PI / 2), materials.gloss({ color: "#0b0d12", roughness: 0.08 }));
      lens.position.set(bump.position.x + (index === 2 ? -0.1 : 0.1) * width, bump.position.y + (index === 0 ? 0.1 : index === 1 ? -0.1 : 0) * width, bump.position.z - depth * 0.2);
      group.add(lens);
    }
    for (const [side, y, long] of [[1, 0.17, 0.11], [-1, 0.2, 0.07], [-1, 0.11, 0.07]] as const) {
      const button = createMesh(slab(height * 0.006, height * long, depth * 0.34, height * 0.003, height * 0.0015), frame.material as THREE.Material);
      button.position.set(side * (width / 2 + height * 0.0015), height * y, 0);
      group.add(button);
    }
    return group;
  };
}
