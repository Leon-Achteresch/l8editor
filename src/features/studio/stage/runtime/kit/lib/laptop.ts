import * as THREE from "three";
import { withDefaults } from "../../scene/lib/names";
import type { LaptopGroup, LaptopOptions, ScreenSource } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { describe } from "./describe";
import { materials } from "./materials";
import { createMesh } from "./mesh";
import { screenMaterial, screenPicture } from "./screens";
import { flatPanel, slab } from "./shapes";

const SCREEN = { width: 1280, height: 800 };
const ROWS = [14, 14, 13, 12];

function keyboard(width: number, depth: number, top: number): THREE.InstancedMesh {
  const count = ROWS.reduce((sum, keys) => sum + keys, 0) + 1;
  const [area, pitch] = [width * 0.84, (depth * 0.42) / 5];
  const key = slab(1, 1, 0.24, 0.16, 0.06).rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(key, materials.satin({ color: "#17181b", roughness: 0.6, clearcoat: 0 }), count);
  const matrix = new THREE.Matrix4();
  let index = 0;
  const put = (x: number, row: number, wide: number) => mesh.setMatrixAt(index++, matrix.makeScale(wide, pitch * 0.5, pitch * 0.84).setPosition(x, top, -depth * 0.36 + row * pitch));
  ROWS.forEach((keys, row) => {
    const step = area / keys;
    for (let place = 0; place < keys; place++) put(-area / 2 + step * (place + 0.5), row, step * 0.88);
  });
  put(0, ROWS.length, area * 0.42);
  mesh.receiveShadow = true;
  return mesh;
}

export function createLaptop(context: KitContext) {
  return async (options?: LaptopOptions): Promise<LaptopGroup> => {
    const { screen, color, width, open, name } = withDefaults("kit.laptop", { screen: undefined as ScreenSource | undefined, color: "#c3c6cc", width: 4, open: 108, name: "Laptop" }, options);
    const depth = width * 0.69;
    const thick = width * 0.034;
    const metal = materials.brushed({ color, roughness: 0.38, detail: 0 });
    const picture = await screenPicture(context, "kit.laptop", screen, SCREEN.width, SCREEN.height);
    const group = describe(new THREE.Group(), "Laptop", name, picture.text);
    const base = createMesh(slab(width, depth, thick, width * 0.035, thick * 0.32).rotateX(-Math.PI / 2), metal);
    base.position.y = thick / 2;
    const pad = createMesh(flatPanel(width * 0.36, depth * 0.33, width * 0.014).rotateX(-Math.PI / 2), materials.satin({ color, roughness: 0.32, clearcoat: 0.2 }), { cast: false });
    pad.position.set(0, thick + width * 0.0006, depth * 0.28);
    const lid = new THREE.Group();
    lid.position.set(0, thick * 0.95, -depth / 2 + thick * 0.4);
    const height = depth * 0.98;
    const shell = createMesh(slab(width, height, thick * 0.5, width * 0.035, thick * 0.18), metal);
    shell.position.set(0, height / 2, -thick * 0.25);
    const bezel = createMesh(flatPanel(width * 0.985, height * 0.975, width * 0.03), materials.gloss({ color: "#07080a", roughness: 0.2 }), { cast: false });
    bezel.position.set(0, height / 2, width * 0.0006);
    const shownWidth = Math.min(width * 0.945, (height * 0.915 * SCREEN.width) / SCREEN.height);
    const display = createMesh(flatPanel(shownWidth, (shownWidth * SCREEN.height) / SCREEN.width, width * 0.008), screenMaterial(picture.texture), { cast: false });
    display.position.set(0, height / 2 + height * 0.004, width * 0.0014);
    display.name = "Bildschirm";
    lid.add(shell, bezel, display);
    group.add(base, pad, keyboard(width, depth, thick), lid);
    const setOpen = (degrees: number) => { lid.rotation.x = THREE.MathUtils.degToRad(90 - Math.min(170, Math.max(0, degrees))); };
    setOpen(open);
    return Object.assign(group, { lid, setOpen });
  };
}
