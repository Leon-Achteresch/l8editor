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

for (const [theme, rules] of Object.entries(themes)) {
  const colors = new Map([...rules.matchAll(/--l8-([\w-]+):\s*(#[\da-f]{6});/gi)].map((match) => [match[1], match[2]]));
  const color = (name: string) => {
    const value = colors.get(name);
    if (!value) throw new Error(`Missing ${theme} color: ${name}`);
    return value;
  };
  describe(`${theme} theme contrast`, () => {
    it.each(["panel", "control", "elevated", "canvas", "hover"])("keeps primary and secondary text legible on %s", (background) => {
      for (const foreground of ["text", "secondary", "muted"]) {
        expect(contrastRatio(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
      }
    });
    it.each([
      ["action-ink", "action"], ["action-ink", "action-hover"], ["accent", "panel"],
      ["success", "success-surface"], ["warning", "warning-surface"], ["danger", "danger-surface"],
    ])("keeps %s legible on %s", (foreground, background) => {
      expect(contrastRatio(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
    });
    it("distinguishes input boundaries from their fill", () => {
      expect(contrastRatio(color("border-input"), color("control"))).toBeGreaterThanOrEqual(3);
    });
  });
}
