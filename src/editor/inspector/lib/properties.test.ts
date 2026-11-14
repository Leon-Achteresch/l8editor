import { expect, it } from "vitest";
import { isKeyAtPlayhead, keyCompTime, keyEditBatch, parsePropertyDraft, propertyGroupSchema } from "./properties";
import type { PropertyContext, PropertyValue } from "../types/properties";

const property: PropertyValue = { path: "transform/position", uid: 9, name: "Position", type: "vec2", value: [20, 30], keys: [{ time: 0.5, value: [20,30], in: "Linear", out: "Linear" }] };
const context: PropertyContext = { comp: 1, layer: 3, time: 2, frameRate: 30, duration: 5, start: 1, stretch: 200, busy: false, execute: async () => true };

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
it("decodes nested native property groups and supplies empty key lists", () => {
  const group = propertyGroupSchema.parse({ path: "", uid: 0, name: "Root", children: [
    { path: "transform", uid: 1, name: "Transform", children: [{ path: "transform/opacity", uid: 2, name: "Opacity", type: "scalar", value: 100 }] },
  ] });
  expect(group.children).toHaveLength(1);
  expect(() => propertyGroupSchema.parse({ path: "", uid: 0, name: "Root", children: [{ invalid: true }] })).toThrow();
});

it("saves native plain Source Text literally, including quotes, line breaks and JSON-like text", () => {
  const text: PropertyValue = { ...property, type: "text", value: "Title", keys: [] };
  for (const value of ['Grüße 🌿\n"L8"', '{"text":"literal"}', "", "null", "100"]) {
    expect(parsePropertyDraft(text, value)).toBe(value);
  }
});
