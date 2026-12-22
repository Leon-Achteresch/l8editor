import ts from "typescript";

const COMPARING_CALLS = /(?:includes|has|literal|enum|startsWith|endsWith|closest|matches|querySelector(?:All)?|getItem|setItem|getExtension|normalize)$/;
const VISIBLE = /^\P{L}*\p{Lu}|\s/u;
const SVG_PATH = /^M-?[\d.]/;

function isCode(node: ts.Node): boolean {
  const { parent } = node;
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isLiteralTypeNode(parent)) return true;
  if (ts.isBinaryExpression(parent)) return [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(parent.operatorToken.kind);
  if (ts.isPropertyAssignment(parent)) return parent.name === node;
  if (ts.isElementAccessExpression(parent) || ts.isCaseClause(parent)) return true;
  if (ts.isArrayLiteralExpression(parent)) return isCode(parent);
  if (ts.isPropertyAccessExpression(parent)) return COMPARING_CALLS.test(parent.name.text);
  return ts.isCallExpression(parent) && COMPARING_CALLS.test(parent.expression.getText());
}

export function interfaceTexts(source: ts.SourceFile): string[] {
  const texts: string[] = [];
  const add = (text: string) => {
    const visible = text.replace(/\s+/g, " ").trim();
    if (visible && VISIBLE.test(visible) && !SVG_PATH.test(visible)) texts.push(visible);
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxAttribute(node) && node.name.getText() === "className") return;
    if (ts.isJsxText(node)) add(node.text);
    else if (ts.isStringLiteralLike(node) && !isCode(node)) add(node.text);
    else if (ts.isTemplateExpression(node)) {
      add(node.head.text);
      for (const span of node.templateSpans) add(span.literal.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return texts;
}
