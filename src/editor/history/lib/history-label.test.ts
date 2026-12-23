import { expect, it } from "vitest";
import { historyLabel } from "./history-label";

it.each([
  ["Move Layers", "Ebenen verschoben"], ["Apply Transition", "Übergang gesetzt"], ["Apply Gaussian Blur", "Gaussian Blur angewendet"],
  ["Layer Switch (motionBlur)", "Ebenenschalter geändert"], ["Unknown", "Unknown"],
])("names %s in German where possible", (label, expected) => {
  expect(historyLabel(label)).toBe(expected);
});
