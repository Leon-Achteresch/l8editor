import { expect, it } from "vitest";
import { filterProperties } from "./filter-properties";
import type { PropertyGroup } from "../types/properties";
const tree: PropertyGroup = { path: "", uid: 0, name: "Layer", children: [
  { path: "transform", uid: 1, name: "Transform", children: [
    { path: "transform/position", uid: 2, name: "Position", type: "vec3", value: [0, 0, 0], keys: [] },
    { path: "transform/opacity", uid: 3, name: "Opacity", type: "float", value: 100, keys: [{ time: 0, value: 100, in: "linear", out: "linear" }] },
  ] },
] };
it("reveals the requested transform property or animated values without changing the source tree", () => {
  expect(filterProperties(tree, "position")?.children).toMatchObject([{ children: [{ name: "Position" }] }]);
  expect(filterProperties(tree, "animated")?.children).toMatchObject([{ children: [{ name: "Opacity" }] }]);
  expect(tree.children).toHaveLength(1);
  expect(filterProperties(tree, "")).toBe(tree);
});

it("reveals exactly the requested property path and retains its group ancestry", () => {
  expect(filterProperties(tree, "path:transform/opacity")?.children).toMatchObject([{ path: "transform", children: [{ path: "transform/opacity" }] }]);
  expect(filterProperties(tree, "path:transform/op")?.children).toEqual([]);
  expect(filterProperties(tree, "path:missing")?.children).toEqual([]);
  expect(tree.children[0]).toMatchObject({ children: [{ name: "Position" }, { name: "Opacity" }] });
});
