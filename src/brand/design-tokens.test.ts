/// <reference types="node" />
// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { contrastRatio } from "./lib/contrast-ratio";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

const themes = {
  light: css.slice(css.indexOf(":root {"), css.indexOf(".dark {")),
  dark: css.slice(css.indexOf(".dark {"), css.indexOf(":root, .dark")),
};
const studioLight = css.indexOf(":root[data-view=studio] {");
const studioDark = css.indexOf(":root.dark[data-view=studio] {");
Object.assign(themes, { "studio light": themes.light + css.slice(studioLight, studioDark), "studio dark": themes.dark + css.slice(studioDark) });

const surfaces = ["ground", "plate", "well", "key", "key-hover", "float"];

for (const [theme, rules] of Object.entries(themes)) {
  const colors = new Map([...rules.matchAll(/--l8-([\w-]+):\s*(#[\da-f]{6});/gi)].map((match) => [match[1], match[2]]));
  const color = (name: string) => {
    const value = colors.get(name);
    if (!value) throw new Error(`Missing ${theme} color: ${name}`);
    return value;
  };
  describe(`${theme} theme contrast`, () => {
    it.each(surfaces)("keeps every text tier legible on %s", (background) => {
      for (const foreground of ["ink", "ink-2", "ink-3"]) {
        expect(contrastRatio(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
      }
    });
    it.each(["key-active", "raised"])("keeps primary and secondary text legible on selected %s", (background) => {
      for (const foreground of ["ink", "ink-2"]) {
        expect(contrastRatio(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
      }
    });
    it.each([
      ["primary-ink", "primary"], ["primary-ink", "primary-hover"], ["accent", "plate"], ["accent", "accent-soft"],
      ["accent-ink", "accent"], ["success", "success-surface"], ["warning", "warning-surface"], ["danger", "danger-surface"],
    ])("keeps %s legible on %s", (foreground, background) => {
      expect(contrastRatio(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
    });
    it.each(["plate", "ground"])("keeps status text legible directly on %s", (background) => {
      for (const foreground of ["success", "warning", "danger"]) {
        expect(contrastRatio(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
      }
    });
    it("keeps placeholder text legible inside fields", () => {
      expect(contrastRatio(color("ink-3"), color("field"))).toBeGreaterThanOrEqual(4.5);
    });
    it.each(["plate", "well"])("distinguishes focused input boundaries on %s", (background) => {
      expect(contrastRatio(color("focus"), color(background))).toBeGreaterThanOrEqual(3);
    });
  });
}
