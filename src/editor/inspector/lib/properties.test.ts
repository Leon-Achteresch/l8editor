import { beforeAll, expect, it } from "vitest";
import { loadEffectLabels } from "./effect-labels";
import { keyCompTime } from "./key-time";
import { isKeyAtPlayhead, keyEditBatch, parsePropertyDraft, propertyDraft, propertyGroupSchema } from "./properties";
import { blendModeLabel, optionLabel, propertyLabel, propertyTerm } from "./property-labels";
import type { PropertyContext, PropertyValue } from "../types/properties";

const property: PropertyValue = { path: "transform/position", uid: 9, name: "Position", type: "vec2", value: [20, 30], keys: [{ time: 0.5, value: [20,30], in: "Linear", out: "Linear" }] };
const context: PropertyContext = { comp: 1, layer: 3, time: 2, frameRate: 30, duration: 5, start: 1, stretch: 200, busy: false, execute: async () => true };

beforeAll(loadEffectLabels);

it("positions keys in composition time for shifted, stretched and reversed layers", () => {
  expect(keyCompTime(0.5, context)).toBe(2);
  expect(keyCompTime(0.5, { start: 3, stretch: -200 })).toBe(2);
  expect(isKeyAtPlayhead(property, context)).toBe(true);
  expect(isKeyAtPlayhead(property, { ...context, time: 2 + 1 / 30 })).toBe(false);
});
it("selects the exact layer-time key before deleting it in one undoable batch", () => {
  const batch = keyEditBatch(property, context, 0.5, "keys.delete");
  expect(batch.steps).toEqual([
    { command: "keys.select", params: { comp: 1, keys: [{ layer: 3, prop: "transform/position", time: 0.5 }], timeBase: "layer" } },
    { command: "keys.delete", params: {} },
  ]);
});
it("validates scalar and vector dimensions without coercing missing or infinite numbers", () => {
  expect(parsePropertyDraft(property, "[10,40]")).toEqual([10, 40]);
  for (const value of ["[1]", "[1,null]", "[1,2,3]", "[1,1e999]"]) expect(() => parsePropertyDraft(property, value)).toThrow();
  expect(() => parsePropertyDraft({ ...property, type: "scalar" }, '"40"')).toThrow();
  expect(parsePropertyDraft({ ...property, type: "string" }, 'Hello "L8"')).toBe('Hello "L8"');
});
it("shows long numbers rounded and keeps the exact value of every part that was not edited", () => {
  const scalar: PropertyValue = { ...property, type: "scalar", value: 183.6241610738255 };
  const position: PropertyValue = { ...property, type: "vec3", value: [183.6241610738255, -0.00004, 1 / 3] };
  expect(propertyDraft(scalar)).toBe("183.624");
  expect(propertyDraft(position)).toBe("[183.624,0,0.3333]");
  expect(parsePropertyDraft(scalar, propertyDraft(scalar))).toBe(183.6241610738255);
  expect(parsePropertyDraft(position, "[200.123456,0,0.3333]")).toEqual([200.123456, -0.00004, 1 / 3]);
  expect(propertyDraft({ ...property, type: "path", value: [0.123456789] })).toBe("[0.123456789]");
});
it("decodes nested native property groups and supplies empty key lists", () => {
  const group = propertyGroupSchema.parse({ path: "", uid: 0, name: "Root", children: [
    { path: "transform", uid: 1, name: "Transform", children: [{ path: "transform/opacity", uid: 2, name: "Opacity", type: "scalar", value: 100 }] },
  ] });
  expect(group.children).toHaveLength(1);
  expect(() => propertyGroupSchema.parse({ path: "", uid: 0, name: "Root", children: [{ invalid: true }] })).toThrow();
});

it("shows engine properties and effect parameters in German but keeps effect names and paths as delivered", () => {
  const group = propertyGroupSchema.parse({ path: "", uid: 0, name: "Titel", children: [
    { path: "transform/anchor", uid: 1, name: "Anchor Point", type: "vec2", value: [0, 0] },
    { path: "effects", uid: 2, name: "Effects", children: [{ path: "effects/#1", uid: 3, name: "Offset", effect: "plugin.offset", children: [
      { path: "effects/#1/color", uid: 4, name: "Color", type: "color", value: [0, 0, 0, 1] },
      { path: "effects/#1/zoom", uid: 5, name: "Zoom", type: "scalar", value: 1 },
      { path: "effects/#1/knee", uid: 6, name: "Knee (dB)", type: "scalar", value: 1 },
    ] }] },
  ] });
  expect(group).toMatchObject({ name: "Titel", children: [
    { path: "transform/anchor", name: "Ankerpunkt" },
    { path: "effects", name: "Effekte", children: [{ name: "Offset", children: [{ path: "effects/#1/color", name: "Farbe" }, { name: "Zoom" }, { name: "Knick (dB)" }] }] },
  ] });
});

it("keeps names the user gave to shapes, masks and animators", () => {
  const group = propertyGroupSchema.parse({ path: "", uid: 0, name: "Form", children: [
    { path: "contents", uid: 1, name: "Contents", children: [{ path: "contents/group", uid: 2, name: "Start", children: [
      { path: "contents/group/transform", uid: 3, name: "Transform", children: [] },
      { path: "contents/group/contents/rect#2", uid: 4, name: "Zoom", children: [{ path: "contents/group/contents/rect#2/size", uid: 5, name: "Size", type: "vec2", value: [10, 10] }] },
    ] }] },
    { path: "masks", uid: 6, name: "Masks", children: [{ path: "masks/mask", uid: 7, name: "Color", children: [] }] },
  ] });
  expect(group).toMatchObject({ children: [
    { name: "Inhalt", children: [{ name: "Start", children: [{ name: "Transformieren" }, { name: "Zoom", children: [{ name: "Größe" }] }] }] },
    { name: "Masken", children: [{ name: "Color" }] },
  ] });
});

it("translates numbered default names of shapes and masks but no other name in that place", () => {
  expect(propertyLabel("contents/group", "Group 1")).toBe("Gruppe 1");
  expect(propertyLabel("contents/group/contents/rect", "Rectangle Path 12")).toBe("Rechteck 12");
  expect(propertyLabel("masks/mask#2", "Mask 2")).toBe("Maske 2");
  for (const name of ["Mask", "Group 1 Kopie", "Start 1", "Mein Fill 1", "Group"]) expect(propertyLabel("contents/group", name)).toBe(name);
});

it("translates layer styles and their values", () => {
  expect(propertyLabel("layerStyles", "Layer Styles")).toBe("Ebenenstile");
  expect(propertyLabel("layerStyles/dropShadow", "Drop Shadow")).toBe("Schlagschatten");
  expect(propertyLabel("layerStyles/dropShadow/useGlobalLight", "Use Global Light")).toBe("Globales Licht verwenden");
});

it("explains a property by its place, not by a matching word", () => {
  expect(propertyTerm("transform/scale", "Skalierung")).toBe("scale");
  expect(propertyTerm("contents/rect/size", "Größe")).toBeNull();
  expect(propertyTerm("effects/#1", "Grid")).toBeNull();
  expect(propertyTerm("effects/#1/threshold", "Schwellwert")).toBeNull();
  expect(propertyTerm("effects/#1/scale", "Skalierung")).toBeNull();
  expect(propertyTerm("masks/mask", "Kamera")).toBeNull();
  expect(propertyTerm("text/animators/animator/selectors/rangeSelector/advanced/shape", "Auswahlform")).toBeNull();
  expect(propertyTerm("motionTrackers/tracker", "Anfang")).toBeNull();
  expect(propertyTerm("transform/position", "Position")).toBe("position");
});

it("saves native plain Source Text literally, including quotes, line breaks and JSON-like text", () => {
  const text: PropertyValue = { ...property, type: "text", value: "Title", keys: [] };
  for (const value of ['Grüße 🌿\n"L8"', '{"text":"literal"}', "", "null", "100"]) {
    expect(parsePropertyDraft(text, value)).toBe(value);
  }
});

it("shows the choices of engine properties in German and keeps names the user gave", () => {
  expect(optionLabel("contents/group/contents/fill/blend", "Screen")).toBe("Negativ multiplizieren");
  expect(optionLabel("text/moreOptions/anchorGrouping", "Line")).toBe("Zeile");
  expect(optionLabel("effects/#1/type", "Line")).toBe("Linie");
  expect(optionLabel("effects/#1/mask", "Mask 2")).toBe("Maske 2");
  expect(optionLabel("effects/#1/mapSource", "Effects & Masks")).toBe("Effekte und Masken");
  expect(optionLabel("effects/#1/space", "Rec. 2020")).toBe("Rec. 2020");
  expect(optionLabel("text/pathOptions/path", "None")).toBe("Ohne");
  expect(optionLabel("text/pathOptions/path", "Center")).toBe("Center");
  expect(optionLabel("essential/eg1", "Star")).toBe("Star");
  expect(blendModeLabel("Multiply")).toBe("Multiplizieren");
  const blend = { path: "contents/fill/blend", uid: 1, name: "Blend Mode", type: "enum", value: 0, options: [{ value: 0, label: "Normal" }, { value: 4, label: "Multiply" }] };
  expect(propertyGroupSchema.parse({ path: "", uid: 0, name: "Form", children: [blend] })).toMatchObject({ children: [{ options: [{ value: 0, label: "Normal" }, { value: 4, label: "Multiplizieren" }] }] });
});
