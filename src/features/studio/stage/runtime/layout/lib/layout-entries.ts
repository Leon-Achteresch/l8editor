import type * as THREE from "three";
import { descriptionOf } from "../../kit/lib/describe";
import { isGround } from "../../render/lib/ground-marker";
import type { LayoutEntry } from "../types/layout";

const PLAIN_KIND = "Objekt";

export function layoutEntries(scene: THREE.Scene): LayoutEntry[] {
  const entries: LayoutEntry[] = [];
  const names = new Map<string, number>();

  const uniqueName = (name: string) => {
    const seen = (names.get(name) ?? 0) + 1;
    names.set(name, seen);
    return seen === 1 ? name : `${name} ${seen}`;
  };

  const collect = (object: THREE.Object3D, owner: LayoutEntry | null) => {
    if (!object.visible || isGround(object) || (object as THREE.Light).isLight) return;
    const described = descriptionOf(object);
    const starts = !owner && (described !== undefined || object.name !== "");
    const entry = starts ? { root: object, name: uniqueName(object.name || described?.kind || PLAIN_KIND), kind: described?.kind ?? PLAIN_KIND, ...(described?.text ? { text: described.text } : {}), meshes: [] } : owner;
    if (starts && entry) entries.push(entry);
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && entry) entry.meshes.push(mesh);
    object.children.forEach((child) => collect(child, entry));
  };

  scene.children.forEach((child) => collect(child, null));
  return entries.filter((entry) => entry.meshes.length > 0);
}
