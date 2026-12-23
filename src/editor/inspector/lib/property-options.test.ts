import { expect, it } from "vitest";
import { propertyChoices } from "./property-options";

const layers = [{ id: 7, name: "Titel" }, { id: 3, name: "Bild" }];
const choices = (draft: string, current = layers) => {
  const options = propertyChoices({ type: "layer" }, current, draft);
  return options && "load" in options ? { label: options.currentLabel, all: options.load() } : null;
};

it("offers every layer by name and none for a layer value", () => {
  expect(choices("null")).toEqual({ label: "Keine", all: [{ value: "null", label: "Keine" }, { value: 7, label: "1. Titel" }, { value: 3, label: "2. Bild" }] });
});

it("follows a chosen layer through renaming, reordering and deletion", () => {
  expect(choices("3")?.label).toBe("2. Bild");
  expect(choices("3", [{ id: 3, name: "Foto" }, { id: 7, name: "Titel" }])?.label).toBe("1. Foto");
  expect(choices("3", [{ id: 7, name: "Titel" }])).toMatchObject({ label: "Unbekannte Ebene", all: [{ value: "null" }, { value: 7 }] });
});

it("keeps unknown engine choices visible and leaves other values to their own field", () => {
  const options = [{ value: 0, label: "Aus" }];
  expect(propertyChoices({ type: "enum", options }, layers, "0")).toBe(options);
  expect(propertyChoices({ type: "enum", options }, layers, "4")).toEqual([...options, { value: "4", label: "Unbekannt (4)", disabled: true }]);
  expect(propertyChoices({ type: "scalar" }, layers, "4")).toBeNull();
});
