import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : file.endsWith(".tsx") ? [file] : [];
  });
}

it("renders native inputs only in ui/Input", () => {
  const root = path.resolve("src");
  const violations: string[] = [];
  for (const file of sourceFiles(root)) {
    if (file === path.join(root, "components/ui/input.tsx")) continue;
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        if (["input", "m.input", "motion.input"].includes(node.tagName.getText(source))) {
          violations.push(path.relative(root, file));
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  expect(violations).toEqual([]);
});
