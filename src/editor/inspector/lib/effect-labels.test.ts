import { beforeAll, expect, it } from "vitest";
import { loadEffectLabels } from "./effect-labels";
import labels from "./effect-labels.json";
import { propertyLabel } from "./property-labels";

const SOURCES = import.meta.glob<string>("../../../../src-tauri/engine/crates/effects/src/**/*.rs", { query: "?raw", import: "default", eager: true });
const PARAMETER_NAME = /\b(?:pp?|prop)\(\s*(?:"[^"]*"|[\w:]+)\s*,\s*"([^"]+)"/g;
const KNOWN_NAMES = new Set(Object.keys(labels.parameters));

beforeAll(loadEffectLabels);

it("translates effect parameters, also numbered ones, but not the effect itself", () => {
  expect(propertyLabel("effects/#1/blurriness", "Blurriness")).not.toBe("Blurriness");
  expect(propertyLabel("effects/#1/color3", "Color 3")).toBe("Farbe 3");
  expect(propertyLabel("effects/#1/mapSource", "Selection Map Source")).toBe("Quelle: Auswahlkarte");
  expect(propertyLabel("effects/#1", "Color 3")).toBe("Color 3");
  expect(propertyLabel("effects/#1/#1/transform", "Transform: Brush 2")).toBe("Transformieren: Pinsel 2");
  expect(propertyLabel("effects/plugin/value", "Sparkle Boost 2")).toBe("Sparkle Boost 2");
});

it("has a German name for every effect parameter of the engine", () => {
  const names = new Set(Object.values(SOURCES).flatMap((source) => [...source.matchAll(PARAMETER_NAME)].map(([, name = ""]) => name)));
  expect(names.size).toBeGreaterThan(1000);
  const isKnown = (name: string) => KNOWN_NAMES.has(name) || propertyLabel("effects/#1/x", name) !== name;
  expect([...names].filter((name) => !isKnown(name))).toEqual([]);
});
