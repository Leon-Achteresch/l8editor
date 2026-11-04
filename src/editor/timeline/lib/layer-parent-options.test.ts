import { expect, it } from "vitest";
import { layerParentOptions } from "./layer-parent-options";

const layer = (id: number, parent: number | null) => ({ id, parent, name: `Layer ${id}`, type: "Null", in: 0, out: 5, start: 0, stretch: 100 });

it("excludes self and descendants while retaining ancestors and unrelated layers in stack order", () => {
  const layers = [layer(1, null), layer(2, 1), layer(3, 2), layer(4, null)];
  expect(layerParentOptions(layers, 2).map((item) => [item.id, item.index])).toEqual([[1, 1], [4, 4]]);
});

it("does not offer broken or cyclic imported ancestor chains", () => {
  const layers = [layer(1, null), layer(2, 3), layer(3, 2), layer(4, 999), layer(5, 4), layer(6, null)];
  expect(layerParentOptions(layers, 1).map((item) => item.id)).toEqual([6]);
});

it("handles deep imported chains without recursion or changing their order", () => {
  const layers = Array.from({ length: 20_000 }, (_, index) => layer(index + 1, index || null)).reverse();
  expect(layerParentOptions(layers, 1)).toEqual([]);
  expect(layerParentOptions(layers, 20_000).map((item) => item.id)).toEqual(layers.slice(1).map((item) => item.id));
});
