import { expect, it } from "vitest";
import { effectGroupLabel, germanEffect } from "./effect-names";

it("translates untouched effect names, also numbered and from presets", () => {
  expect(effectGroupLabel("ec.blur.gaussian", "Gaussian Blur")).toBe("Gaußsche Unschärfe");
  expect(effectGroupLabel("ec.blur.gaussian", "Gaussian Blur 2")).toBe("Gaußsche Unschärfe 2");
  expect(effectGroupLabel("ec.blur.gaussian", "Heranzoomen · Gaussian Blur")).toBe("Heranzoomen · Gaußsche Unschärfe");
});

it("keeps names the user gave and unknown effects", () => {
  for (const name of ["Gaussian Blur weich", "Mein Blur", "A · B", "Gaussian Blurs"]) expect(effectGroupLabel("ec.blur.gaussian", name)).toBe(name);
  expect(effectGroupLabel("plugin.unknown", "Sparkle")).toBe("Sparkle");
  expect(germanEffect("plugin.unknown", "Sparkle", "Custom")).toMatchObject({ name: "Sparkle", category: "Custom" });
});
