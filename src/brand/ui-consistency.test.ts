/// <reference types="node" />
// @vitest-environment node
import ts from "typescript";
import { expect, it } from "vitest";
import { sourceStyles } from "./lib/source-styles";

const components = import.meta.glob<string>("/src/**/*.tsx", { query: "?raw", import: "default", eager: true });
const styles = sourceStyles();

const TOKENS = "/src/brand/tokens.css";
const NATIVE_CONTROLS = new Set(["button", "input", "select", "textarea", "dialog"]);
const CONTROL_BASES = ["/src/components/ui/", "/src/components/interaction/MotionTextarea.tsx"];
const PROJECT_COLOR_SOURCES = ["/src/components/ui/", "/src/editor/addons/MatchCutOptions.tsx", "/src/editor/composition/subtitles/lib/caption-looks.ts", "/src/editor/timeline/LayerCreationMenu.tsx", "/src/editor/viewer/CompositionCanvas.tsx"];

const COLOR = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(|(?<![\w-])(?:white|black)(?![\w-])/i;
const FONT_SIZE = /^font(?:-size)?$/;
const PIXELS = /(?<![\w.-])\d*\.?\d+px/;

const allowed = (path: string, prefixes: string[]) => prefixes.some((prefix) => path.startsWith(prefix));

function declarations(css: string) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, "url()").matchAll(/([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)]
    .map((match) => ({ property: match[1] ?? "", value: (match[2] ?? "").trim() }));
}

function styleViolations(violates: (property: string, value: string) => boolean) {
  return Object.entries(styles).filter(([path]) => path !== TOKENS)
    .flatMap(([path, css]) => declarations(css).filter(({ property, value }) => violates(property, value)).map(({ property, value }) => `${path} ${property}: ${value}`));
}

function componentViolations(prefixes: string[], violates: (node: ts.Node, source: ts.SourceFile) => boolean) {
  const violations: string[] = [];
  for (const [path, source] of Object.entries(components)) {
    if (path.includes(".test.") || allowed(path, prefixes)) continue;
    const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if (violates(node, ast)) violations.push(`${path}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}`);
      ts.forEachChild(node, visit);
    };
    visit(ast);
  }
  return violations;
}

it("renders native controls and dialogs only inside the shared base components", () => {
  expect(componentViolations(CONTROL_BASES, (node, source) => {
    if (!ts.isJsxOpeningElement(node) && !ts.isJsxSelfClosingElement(node)) return false;
    const tag = node.tagName.getText(source);
    return NATIVE_CONTROLS.has(tag.replace(/^(?:m|motion)\./, ""));
  }), "Use Button, IconButton, Input, StudioSelect, MotionTextarea or Dialog").toEqual([]);
});

it("takes reduced motion from the app setting as well as from the system", () => {
  const direct = Object.entries(components).filter(([, source]) => /\buseReducedMotion\b[^;]*from "motion\/react"/.test(source)).map(([path]) => path);
  expect(direct, "Import useReducedMotion from @/hooks/use-reduced-motion").toEqual([]);
});

it("keeps interface colors in the design tokens", () => {
  expect(styleViolations((property, value) => !property.startsWith("mask") && COLOR.test(value)), "Use a --l8-* color token").toEqual([]);
  expect(componentViolations(PROJECT_COLOR_SOURCES, (node) =>
    (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(node.text)), "Use a --l8-* color token").toEqual([]);
});

it("keeps font sizes and corner radii on the shared scale", () => {
  expect(styleViolations((property, value) => FONT_SIZE.test(property) && PIXELS.test(value.split("/")[0] ?? "")), "Use a --l8-type-* token").toEqual([]);
  expect(styleViolations((property, value) => property === "border-radius" && PIXELS.test(value) && !value.includes("var(")), "Use a --l8-radius-* token").toEqual([]);
});

it("reads real stylesheets and recognizes literal colors and fixed sizes", () => {
  expect(styles[TOKENS]).toContain("--l8-type-2xs");
  expect(Object.keys(styles).length).toBeGreaterThan(30);
  expect(declarations(".a { color: #fff; font: 500 9px/1 mono; background: url(\"#abc\"); }").map(({ value }) => value)).toEqual(["#fff", "500 9px/1 mono", "url()"]);
  expect(PIXELS.test("500 9px")).toBe(true);
  expect(PIXELS.test("500 var(--l8-type-2xs)")).toBe(false);
  for (const color of ["#fff", "rgb(0 0 0 / .3)", "color-mix(in srgb, red, white 40%)"]) expect(COLOR.test(color)).toBe(true);
  for (const color of ["var(--l8-ink)", "transparent", "currentColor"]) expect(COLOR.test(color)).toBe(false);
});
