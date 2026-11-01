import ts from "typescript";
import { expect, it } from "vitest";

const sources = import.meta.glob<string>("/src/**/*.{ts,tsx}", {
  query: "?raw", import: "default", eager: true,
});

it("keeps native button creation inside the shared Button component", () => {
  const violations: string[] = [];
  for (const [path, source] of Object.entries(sources)) {
    if (path.includes(".test.") || path === "/src/components/ui/button.tsx") continue;
    const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const report = (node: ts.Node) => {
      const { line } = ast.getLineAndCharacterOfPosition(node.getStart(ast));
      violations.push(`${path}:${line + 1}`);
    };
    const visit = (node: ts.Node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(ast);
        if (tag === "button" || tag.endsWith(".button")) report(node);
        if (tag === "input" && node.attributes.properties.some((prop) =>
          ts.isJsxAttribute(prop) && prop.name.getText(ast) === "type" &&
          prop.initializer && ts.isStringLiteral(prop.initializer) &&
          ["button", "submit", "reset"].includes(prop.initializer.text))) report(node);
      }
      if (ts.isStringLiteral(node) && node.text === "button" &&
          (ts.isConditionalExpression(node.parent) ||
            (ts.isCallExpression(node.parent) && /(?:createElement|create)$/.test(node.parent.expression.getText(ast)) && node.parent.arguments[0] === node))) report(node);
      ts.forEachChild(node, visit);
    };
    visit(ast);
  }
  expect(violations, "Use ui/button or IconButton instead of creating a button").toEqual([]);
});
