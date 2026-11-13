import { expect, it, vi } from "vitest";
import { motionPresetBatch } from "./motion-preset";
import type { PropertyContext, PropertyGroup } from "../../inspector/types/properties";

const context: PropertyContext = { comp: 1, layer: 2, time: 1, frameRate: 30, duration: 5, start: 0.5, stretch: 200, busy: false, execute: vi.fn() };
const opacity = { path: "transform/opacity", name: "Opacity", uid: 1, type: "scalar", value: 75, keys: [] };
const tree: PropertyGroup = { path: "", name: "Layer", uid: 0, children: [opacity, { path: "transform/position", name: "Position", uid: 2, type: "vec3", value: [200, 100, 0], keys: [] }] };

it("preserves target appearance and composition timing for stretched layers", () => {
  const batch = motionPresetBatch("rise", tree, context);
  const keys = batch.steps.filter((step) => step.command === "prop.addKey");
  expect(keys.map((key) => key.params.value)).toEqual([0, 75, [200, 148, 0], [200, 100, 0]]);
  expect(keys.map((key) => key.params.time)).toEqual([1, 1.6, 1, 1.6]);
  expect(keys.every((key) => key.params.timeBase === "comp")).toBe(true);
  expect(tree.children[1]).toHaveProperty("value", [200, 100, 0]);
});

it("protects existing animation and expressions", () => {
  for (const animation of [{ keys: [{ time: 0, value: 75, in: "Linear", out: "Linear" }] }, { expression: "time * 10" }]) {
    expect(() => motionPresetBatch("fade", { ...tree, children: [{ ...opacity, ...animation }] }, context)).toThrow("Vorhandene Keyframes");
  }
});

it("fits to short remaining ranges and refuses the last frame", () => {
  const batch = motionPresetBatch("fade", tree, { ...context, time: 4.9 });
  expect(batch.steps[1].params.time).toBeCloseTo(149 / 30);
  expect(() => motionPresetBatch("fade", tree, { ...context, time: 149 / 30 })).toThrow("mindestens einen Frame");
});

it("slides from the left while preserving all position dimensions", () => {
  const batch = motionPresetBatch("slide", tree, context, { duration: 1, direction: "in" });
  const keys = batch.steps.filter((step) => step.command === "prop.addKey");
  expect(keys.map((key) => key.params.value)).toEqual([0, 75, [152, 100, 0], [200, 100, 0]]);
  expect(keys.map((key) => key.params.time)).toEqual([1, 2, 1, 2]);
});

it("scales relative to the layer's appearance and reverses the exit keyframes", () => {
  const scale = { path: "transform/scale", uid: 3, name: "Scale", type: "vec3", value: [120, 80, 100], keys: [] };
  const batch = motionPresetBatch("pop", { ...tree, children: [...tree.children, scale] }, context, { duration: 0.3, direction: "out" });
  expect(batch.steps.filter((step) => step.command === "prop.addKey").map((key) => key.params.value)).toEqual([75, 0, [120, 80, 100], [96, 64, 80]]);
  expect(scale.value).toEqual([120, 80, 100]);
});

it("refuses missing properties and invalid timing before creating any keys", () => {
  expect(() => motionPresetBatch("pop", tree, context)).toThrow("keine Skalierung");
  expect(() => motionPresetBatch("fade", tree, context, { duration: Number.NaN, direction: "in" })).toThrow("gültig");
  expect(() => motionPresetBatch("fade", tree, { ...context, frameRate: 0 })).toThrow("gültig");
});
