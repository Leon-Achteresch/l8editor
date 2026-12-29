import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.posix.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : /\.tsx?$/.test(file) ? [file] : [];
  });
}

// The UI kit keeps its upstream compound-component structure, as required by AGENTS.md.
const sources = sourceFiles("src").filter(
  (file) => !/components\/ui\/|\.test\.|\/test\/|\.gen\.|\.d\.ts$/.test(file),
);

it("keeps each authored component in its own module and types in types directories", () => {
  const violations: string[] = [];
  for (const file of sources) {
    const ast = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const components = ast.statements.flatMap((node) => {
      if (
        (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) &&
        node.name &&
        /^[A-Z]/.test(node.name.text)
      )
        return [node.name.text];
      if (ts.isVariableStatement(node))
        return node.declarationList.declarations
          .filter(
            (declaration) =>
              /^[A-Z][a-z]/.test(declaration.name.getText(ast)) &&
              declaration.initializer &&
              (ts.isArrowFunction(declaration.initializer) ||
                (ts.isCallExpression(declaration.initializer) &&
                  /(?:forwardRef|memo|motion.create)$/.test(
                    declaration.initializer.expression.getText(ast),
                  ))),
          )
          .map((declaration) => declaration.name.getText(ast));
      return [];
    });
    if (components.length > 1) violations.push(`${file}: ${components.join(", ")}`);
    if (!file.includes("/types/"))
      for (const node of ast.statements) {
        if (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node))
          violations.push(`${file}: ${node.name.text}`);
      }
    if (file.includes("/lib/hooks/")) violations.push(file);
  }
  expect(violations).toEqual([]);
});

it("keeps authored hooks in hooks directories and native selects out of the application", () => {
  const violations: string[] = [];
  for (const file of sourceFiles("src").filter((file) => !file.includes(".test."))) {
    const ast = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    function visit(node: ts.Node) {
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        ["select", "NativeSelect"].includes(node.tagName.getText(ast))
      )
        violations.push(file);
      if (
        ts.isFunctionDeclaration(node) &&
        node.name &&
        /^use[A-Z]/.test(node.name.text) &&
        !file.includes("/hooks/") &&
        !file.includes("/components/ui/")
      )
        violations.push(`${file}: ${node.name.text}`);
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  expect(violations).toEqual([]);
});
