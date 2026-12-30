// @vitest-environment node
import ts from "typescript";
import { expect, it } from "vitest";
import { GLOSSARY, GLOSSARY_IDS, glossaryIdFor, isGlossaryId } from "./lib/glossary";
import { GLOSSARY_DEMOS } from "./lib/glossary-demos";
import { interfaceTexts } from "./test/interface-texts";
import { technicalTerms, uncoveredTerms } from "./test/uncovered-terms";
import { PROPERTY_LABELS } from "@/editor/inspector/lib/property-labels";

const sources = import.meta.glob<string>(["/src/editor/**/*.{ts,tsx}", "/src/features/**/*.{ts,tsx}", "!**/*.test.*", "!**/test/**", "!**/test-data/**", "!/src/features/dev/**", "!/src/features/studio/stage/runtime/**"], {
  query: "?raw", import: "default", eager: true,
});

function parse(path: string, source: string) {
  return ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

it("explains every technical term the interface shows", () => {
  const missing = Object.entries(sources).flatMap(([path, source]) =>
    interfaceTexts(parse(path, source)).flatMap((text) => uncoveredTerms(text).map((term) => `${term} · ${path} · „${text}“`)));
  expect([...new Set(missing)], "Add the term to src/components/glossary/lib/glossary.json or use a simpler word").toEqual([]);
});

it("uses one word for one thing in the interface", () => {
  const replaced = /\b(?:Zeitmarke|Undo|Redo|Textkeys?|Keybereich|Keydaten|Preset|Shift|Ctrl|FPS)\b|⌘|\bKeys?\b(?<!API-Keys?)/;
  const shortcuts = /^(?:\w+(?:\+\w+)+\s*)+$/;
  const found = Object.entries(sources).flatMap(([path, source]) =>
    interfaceTexts(parse(path, source)).filter((text) => replaced.test(text) && /\s/.test(text) && !shortcuts.test(text)).map((text) => `${path} · „${text}“`));
  expect([...new Set(found)], "Abspielkopf, Rückgängig, Keyframe, Vorlage, Umschalt, Strg, fps, API-Key").toEqual([]);
});

it("reports a technical term without an entry, also inside compounds, templates and props", () => {
  const texts = interfaceTexts(parse("sample.tsx", "const a = <p title=\"Rotoskopie starten\">Displacement wählen {`Histogramm ${1} öffnen`}</p>;"));
  expect(texts.flatMap(uncoveredTerms)).toEqual(["Rotoskopie", "Displacement", "Histogramm"]);
  expect(uncoveredTerms("HUD laden")).toEqual(["HUD"]);
  expect(uncoveredTerms("Wellenform anzeigen")).toEqual(["Wellenform"]);
  expect(uncoveredTerms("Keyframes am Abspielkopf setzen")).toEqual([]);
});

it("ignores code that is never shown", () => {
  const texts = interfaceTexts(parse("sample.tsx", "import x from \"./Rotoskopie\"; const name = \"rotoscope-panel\"; const key = \"effect.chromaKey\"; const icon = \"M10.93 5.7a3 3 0 0 1 0 4.6\"; const box = <p className=\"canvas viewport\" />;"));
  expect(texts.flatMap(uncoveredTerms)).toEqual([]);
});

it("explains every property name that contains a technical term", () => {
  const labels = [...PROPERTY_LABELS.values()].filter((label) => technicalTerms(label).length > 0);
  expect(labels).toContain("Textanimatoren");
  expect(labels.filter((label) => glossaryIdFor(label) === undefined)).toEqual([]);
});

it("links only to existing entries and names every term once", () => {
  for (const id of GLOSSARY_IDS) {
    const { term, related } = GLOSSARY[id];
    expect(glossaryIdFor(term), term).toBe(id);
    expect(related.length, id).toBeGreaterThan(0);
    expect(related.filter((other) => !isGlossaryId(other) || other === id), id).toEqual([]);
  }
  expect(GLOSSARY_DEMOS.size).toBe(10);
});

it("keeps every explanation to one short sentence and one short Canva comparison", () => {
  for (const id of GLOSSARY_IDS) {
    const { text, canva } = GLOSSARY[id];
    for (const sentence of canva === undefined ? [text] : [text, canva]) {
      expect(sentence.length, id).toBeLessThanOrEqual(115);
      expect(sentence.match(/[.!?](?=\s+[A-ZÄÖÜ„]|$)/g), `${id}: ${sentence}`).toHaveLength(1);
    }
    if (canva !== undefined) expect(canva, id).toContain("Canva");
  }
});
