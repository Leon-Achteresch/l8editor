import { expect, it } from "vitest";
import { indexProjectItems, projectItemRows } from "./project-items";
import { projectItemName } from "./project-item-name";
import type { ProjectItem } from "../types/project-workspace";

function rowsFor(items: ProjectItem[], expanded: number[], search: string) {
  return projectItemRows(indexProjectItems(items), new Set(expanded), search);
}

const items: ProjectItem[] = [
  { id: 1, name: "Folder", type: "Folder" },
  { id: 2, name: "Second root", type: "Composition", parent: null },
  { id: 3, name: "Nested", type: "Folder", parent: 1 },
  { id: 4, name: "First child", type: "Composition", parent: 1 },
  { id: 5, name: "Deep clip", type: "Footage", parent: 3 },
];

it("preserves depth-first sibling order and hides collapsed descendants", () => {
  expect(rowsFor(items, [], "").map(({ item }) => item.id)).toEqual([1, 2]);
  expect(rowsFor(items, [1, 3], "").map(({ item, depth }) => [item.id, depth]))
    .toEqual([[1, 0], [3, 1], [5, 2], [4, 1], [2, 0]]);
});

it("finds descendants of collapsed folders without changing the input", () => {
  const before = structuredClone(items);
  expect(rowsFor(items, [], "  CLIP  ")).toEqual([{ item: items[4], depth: 0, folderPath: "Folder / Nested" }]);
  expect(items).toEqual(before);
});

it("ignores unreachable items and prevents duplicate and cyclic rows", () => {
  const invalid: ProjectItem[] = [...items, { id: 1, name: "Cycle", type: "Folder", parent: 3 },
    { id: 6, name: "Orphan", type: "Footage", parent: 99 }];
  expect(rowsFor(invalid, [1, 3], "").map(({ item }) => item.id)).toEqual([1, 3, 5, 4, 2]);
});

it("supports twenty thousand nested folders without overflowing the call stack", () => {
  const nested: ProjectItem[] = Array.from({ length: 20_000 }, (_, index) => ({
    id: index + 1, name: `Folder ${index}`, type: "Folder", parent: index || null,
  }));
  const rows = rowsFor(nested, nested.map((item) => item.id), "");
  expect(rows).toHaveLength(nested.length);
  expect(rows.at(-1)).toEqual({ item: nested.at(-1), depth: nested.length - 1 });
});

it("matches all filename fragments regardless of order, retaining punctuation and project order", () => {
  const media = [
    { id: 2, name: "Straße Étude_v2.mov", type: "Footage", parent: 1 },
    { id: 3, name: "Strasse Etude_v2_mov", type: "Footage" },
    { id: 4, name: "ETUDE STRASSE.mov", type: "Footage" },
    { id: 5, name: "Straße.mov", type: "Footage" },
  ];
  expect(rowsFor(media, [], " .mov  etude STRASSE ").map(row => row.item.id)).toEqual([2, 4]);
});

it("keeps hits with missing or circular folder ancestry searchable with unknown locations", () => {
  const broken = [
    { id: 1, name: "Kreis A", type: "Folder", parent: 2 },
    { id: 2, name: "Kreis B", type: "Folder", parent: 1 },
    { id: 3, name: "Clip", type: "Footage", parent: 2 },
    { id: 4, name: "Clip", type: "Footage", parent: 99 },
  ];
  expect(rowsFor(broken, [], "Clip").map(row => row.folderPath)).toEqual([null, null]);
});

it("shows the default folder for solids in German and finds it by both names", () => {
  const solids: ProjectItem[] = [
    { id: 1, name: "Solids", type: "Folder" },
    { id: 2, name: "White Solid 1", type: "Solid", parent: 1 },
    { id: 3, name: "Solids", type: "Composition" },
  ];
  expect(rowsFor(solids, [], "Farbfl").map(({ item }) => item)).toEqual([solids[0]]);
  expect(rowsFor(solids, [], "solids").map(({ item }) => item.id)).toEqual([1, 3]);
  expect(rowsFor(solids, [], "white")).toEqual([{ item: solids[1], depth: 0, folderPath: "Farbflächen" }]);
  expect(solids.map(projectItemName)).toEqual(["Farbflächen", "White Solid 1", "Solids"]);
  expect(projectItemName({ name: "Precomps", type: "Folder" })).toBe("Unterkompositionen");
});
