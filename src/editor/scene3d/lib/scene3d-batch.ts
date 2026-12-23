import { SCENE3D_OBJECTS } from "./scene3d-options";
import type { Scene3dLayer } from "../types/scene3d";

const SURFACE_TYPES = new Set(["Text", "Shape", "3D Model", "3D Primitive"]);

export function hasSurface(layer: Scene3dLayer): boolean {
  return SURFACE_TYPES.has(layer.type);
}

export function isModel(layer: Scene3dLayer): boolean {
  return layer.type === "3D Model";
}

export function objectBatch(kind: string, comp: number) {
  const name = SCENE3D_OBJECTS.find((object) => object.id === kind)?.label ?? "3D";
  const create = kind === "text"
    ? { command: "layer.newText", params: { comp, text: "3D", name: "3D-Text" } }
    : { command: "layer.new3dPrimitive", params: { comp, kind, name, castsShadows: "on" } };
  return { label: `3D: ${name}`, steps: [create, { command: "scene3d.make3d", params: { comp, layers: ["$1.layer"], material: "plastic" } }] };
}
