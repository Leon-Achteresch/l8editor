import * as THREE from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import type { StageMedia } from "../../../types/stage-messages";
import { withDefaults } from "../../scene/lib/names";
import type { SvgGroup, SvgOptions } from "../types/kit";
import { describe } from "./describe";
import { materials } from "./materials";
import { checkMedia } from "./media-texture";
import { createMesh } from "./mesh";
import { smoothSolid } from "./shapes";

const CURVE_STEPS = 16;
const BEVEL_STEPS = 4;
const LAYER_GAP = 0.0015;

async function readSource(source: string | StageMedia): Promise<string> {
  if (typeof source === "string") {
    if (source.includes("<svg")) return source;
    throw new Error("kit.svg braucht den Text eines SVG (<svg …>…</svg>) oder ein SVG aus media.");
  }
  const media = checkMedia("kit.svg", source, ["svg"]);
  const response = await fetch(media.url);
  if (!response.ok) throw new Error(`Das SVG "${media.name}" lässt sich nicht laden.`);
  return response.text();
}

export async function createSvg(source: string | StageMedia, options?: SvgOptions): Promise<SvgGroup> {
  const { height, width, depth, bevel, material, name } = withDefaults("kit.svg", { height: 2, width: null as number | null, depth: 0.25, bevel: 0.02, material: null as THREE.Material | null, name: "Logo" }, options);
  const { paths } = new SVGLoader().parse(await readSource(source));
  const flat = new THREE.Box2();
  const drawn = paths.flatMap((path) => {
    const style = path.userData?.style as { fill?: string; fillOpacity?: number } | undefined;
    if (style?.fill === "none" || style?.fillOpacity === 0) return [];
    const shapes = SVGLoader.createShapes(path);
    shapes.forEach((shape) => shape.getPoints(CURVE_STEPS).forEach((point) => flat.expandByPoint(point)));
    return shapes.length > 0 ? [{ shapes, color: path.color }] : [];
  });
  if (drawn.length === 0) throw new Error("kit.svg: Das SVG hat keine gefüllten Flächen. Linien vorher in Flächen umwandeln.");
  const size = flat.getSize(new THREE.Vector2());
  const middle = flat.getCenter(new THREE.Vector2());
  const scale = width ? width / size.x : height / size.y;
  const parts = drawn.map(({ shapes, color }, index) => {
    const edge = Math.min(bevel, depth / 2);
    const geometry = new THREE.ExtrudeGeometry(shapes, { depth: Math.max(0.0001, depth - edge * 2) / scale, bevelEnabled: edge > 0, bevelSize: edge / scale, bevelThickness: edge / scale, bevelOffset: -edge / scale, bevelSegments: BEVEL_STEPS, curveSegments: CURVE_STEPS });
    geometry.translate(-middle.x, -middle.y, -(depth / 2 - edge) / scale);
    geometry.scale(scale, -scale, scale);
    flipFaces(geometry);
    const part = createMesh(smoothSolid(geometry), material ?? materials.satin({ color: `#${color.getHexString()}` }));
    const seat = new THREE.Group();
    seat.position.z = index * LAYER_GAP;
    seat.add(part);
    return part;
  });
  const group = describe(new THREE.Group(), "Logo", name);
  group.add(...parts.map((part) => part.parent as THREE.Object3D));
  return Object.assign(group, { parts });
}

function flipFaces(geometry: THREE.BufferGeometry): void {
  const { position, uv } = geometry.attributes;
  const swap = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, a: number, b: number) => {
    for (let item = 0; item < attribute.itemSize; item++) {
      const value = attribute.getComponent(a, item);
      attribute.setComponent(a, item, attribute.getComponent(b, item));
      attribute.setComponent(b, item, value);
    }
  };
  for (let index = 0; index < position.count; index += 3) {
    swap(position, index, index + 1);
    if (uv) swap(uv, index, index + 1);
  }
}
