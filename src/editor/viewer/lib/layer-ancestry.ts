import type { LayerLink } from "../types/layer-link";

export function followsAny(moved: ReadonlySet<number>, hierarchy: readonly LayerLink[]) {
  const parents = new Map(hierarchy.map((layer) => [layer.id, layer.parent ?? null]));
  return (layer: LayerLink): boolean => {
    const visited = new Set<number>();
    let parent = layer.parent ?? null;
    while (parent !== null && !visited.has(parent)) {
      if (moved.has(parent)) return true;
      visited.add(parent);
      parent = parents.get(parent) ?? null;
    }
    return false;
  };
}
