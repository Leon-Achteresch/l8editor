import { expect, it } from "vitest";
import { projectItemRows } from "./project-items";
import type { ProjectItem } from "../types/project-workspace";

const items: ProjectItem[] = [
  { id: 1, name: "Folder", type: "Folder" },
  { id: 2, name: "Second root", type: "Composition", parent: null },
  { id: 3, name: "Nested", type: "Folder", parent: 1 },
  { id: 4, name: "First child", type: "Composition", parent: 1 },
  { id: 5, name: "Deep clip", type: "Footage", parent: 3 },
];

it("preserves depth-first sibling order and hides collapsed descendants", () => {
  expect(projectItemRows(items, [], "").map(({ item }) => item.id)).toEqual([1, 2]);
  expect(projectItemRows(items, [1, 3], "").map(({ item, depth }) => [item.id, depth]))
    .toEqual([[1, 0], [3, 1], [5, 2], [4, 1], [2, 0]]);
});

it("finds descendants of collapsed folders without changing the input", () => {
  const before = structuredClone(items);
  expect(projectItemRows(items, [], "  CLIP  ")).toEqual([{ item: items[4], depth: 0 }]);
  expect(items).toEqual(before);
});

it("ignores unreachable items and prevents duplicate and cyclic rows", () => {
  const invalid: ProjectItem[] = [...items, { id: 1, name: "Cycle", type: "Folder", parent: 3 },
    { id: 6, name: "Orphan", type: "Footage", parent: 99 }];
  expect(projectItemRows(invalid, [1, 3], "").map(({ item }) => item.id)).toEqual([1, 3, 5, 4, 2]);
});

it("supports twenty thousand nested folders without overflowing the call stack", () => {
  const nested: ProjectItem[] = Array.from({ length: 20_000 }, (_, index) => ({
    id: index + 1, name: `Folder ${index}`, type: "Folder", parent: index || null,
  }));
  const rows = projectItemRows(nested, nested.map((item) => item.id), "");
  expect(rows).toHaveLength(nested.length);
  expect(rows.at(-1)).toEqual({ item: nested.at(-1), depth: nested.length - 1 });
});
