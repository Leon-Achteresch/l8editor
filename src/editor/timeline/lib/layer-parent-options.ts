import type { TimelineLayer } from "../types/row";

export function layerParentOptions(layers: TimelineLayer[], child: number) {
  const indexed = new Map(layers.map((layer) => [layer.id, layer]));
  const allowed = new Map<number, boolean>([[child, false]]);
  for (const layer of layers) {
    const path: number[] = [];
    const seen = new Set<number>();
    let ancestor: number | null = layer.id;
    while (ancestor !== null && !allowed.has(ancestor) && !seen.has(ancestor)) {
      seen.add(ancestor);
      path.push(ancestor);
      const current = indexed.get(ancestor);
      if (!current) break;
      ancestor = current.parent ?? null;
    }
    const valid = ancestor === null || allowed.get(ancestor) === true;
    for (const id of path) allowed.set(id, valid);
  }
  return layers.flatMap((layer, index) => allowed.get(layer.id) ? [{ ...layer, index: index + 1 }] : []);
}
