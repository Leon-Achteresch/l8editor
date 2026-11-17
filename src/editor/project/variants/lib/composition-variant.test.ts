import { expect, it } from "vitest";
import { connectedSubcomps, variantTreeSchema } from "./composition-variant";

const fixture = { root: 1, revision: 12, nodes: [
  { id: 1, name: "Master", children: [2, 4] },
  { id: 2, name: "Titles", children: [3, 4] },
  { id: 3, name: "Text", children: [] },
  { id: 4, name: "Shared background", children: [] },
] };
it("validates the native DAG and keeps only explicit connected choices", () => {
  expect(variantTreeSchema.parse(fixture)).toEqual(fixture);
  expect(connectedSubcomps(fixture, [3, 4])).toEqual([4]);
  expect(connectedSubcomps(fixture, [2, 3, 4])).toEqual([2, 3, 4]);
  expect(connectedSubcomps(fixture, [3])).toEqual([]);
});
it.each([
  { ...fixture, nodes: [...fixture.nodes, fixture.nodes[1]] },
  { ...fixture, nodes: fixture.nodes.slice(0, 3) },
  { ...fixture, nodes: [...fixture.nodes, { id: 5, name: "Outside", children: [] }] },
  { ...fixture, nodes: fixture.nodes.map(node => node.id === 3 ? { ...node, children: [1] } : node) },
  { ...fixture, revision: -1 }, { ...fixture, root: 99 },
])("rejects malformed graphs %j", raw => expect(variantTreeSchema.safeParse(raw).success).toBe(false));
