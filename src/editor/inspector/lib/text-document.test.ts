import { expect, it } from "vitest";
import { changeTextColor, changeTextFont } from "./text-document";

const draft = JSON.stringify({ text: "Ab", font: "Inter", style: "Regular", fill: [1, 1, 1, 0.8], runs: [
  { len: 1, style: { font: "Inter", style: "Bold", fill: [1, 0, 0, 0.5], apply_fill: false } }, { len: 1, style: { style: "Light" } },
] });

it("keeps the cut of single words that the new font offers", () => {
  expect(JSON.parse(changeTextFont(draft, "Lobster", ["Regular", "Bold"]))).toMatchObject({ font: "Lobster", style: "Regular", runs: [
    { style: { font: "Lobster", style: "Bold", fill: [1, 0, 0, 0.5] } }, { style: { font: "Lobster", style: "Regular" } },
  ] });
});

it("colours every word and keeps its own opacity and outline look", () => {
  expect(JSON.parse(changeTextColor(draft, [0, 0, 1]))).toMatchObject({ fill: [0, 0, 1, 0.8], apply_fill: true, runs: [
    { style: { fill: [0, 0, 1, 0.5], apply_fill: false } }, { style: { fill: [0, 0, 1, 1] } },
  ] });
  expect(changeTextColor("{", [0, 0, 1])).toBe("{");
});
