import { expect, it } from "vitest";
import { budgetProblems, bundleSizes } from "./bundle-budget.mjs";

const chunk = (fileName, kilobytes, { imports = [], isEntry = false, moduleIds = [] } = {}) =>
  [fileName, { type: "chunk", fileName, code: "x".repeat(kilobytes * 1024), imports, isEntry, moduleIds }];
const bundle = Object.fromEntries([
  chunk("main.js", 10, { isEntry: true, imports: ["shared.js"] }),
  chunk("shared.js", 5, { imports: ["main.js"] }),
  chunk("editor.js", 20, { imports: ["shared.js", "timeline.js"], moduleIds: ["C:\\app\\src\\editor\\Editor.tsx"] }),
  chunk("timeline.js", 7),
  chunk("chat.js", 90),
  ["style.css", { type: "asset", fileName: "style.css", source: "" }],
]);

it("counts every script once and leaves lazily loaded ones out", () => {
  expect(bundleSizes(bundle, { editor: "src/editor/Editor.tsx" })).toEqual({ start: 15, editor: 27 });
});

it("names each exceeded limit and stays quiet at the limit", () => {
  expect(budgetProblems({ start: 15, editor: 27 }, { start: 15, editor: 27 })).toEqual([]);
  expect(budgetProblems({ start: 16, editor: 27 }, { start: 15, editor: 20 })).toEqual(["start: 16 KB, erlaubt sind 15 KB", "editor: 27 KB, erlaubt sind 20 KB"]);
});

it("fails when a budgeted module disappears from the bundle", () => {
  expect(() => bundleSizes(bundle, { editor: "src/editor/Gone.tsx" })).toThrow("src/editor/Gone.tsx");
});
