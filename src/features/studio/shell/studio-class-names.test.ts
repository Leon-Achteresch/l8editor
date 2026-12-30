/// <reference types="node" />
// @vitest-environment node
import { expect, it } from "vitest";
import { sourceStyles } from "@/brand/lib/source-styles";

const STUDIO = "/src/features/studio/";
const code = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/features/studio/**"], { query: "?raw", import: "default", eager: true });

function selectors(css: string) {
  return [...css.matchAll(/([^{}]+)\{/g)].flatMap(([, list]) => list.trim().startsWith("@") ? [] : list.split(/,(?![^(]*\))/));
}

it("styles no class the rest of the app uses without a studio class around it, so the editor looks the same after a visit to the studio", () => {
  const styles = Object.entries(sourceStyles());
  const elsewhere = [...styles.filter(([path]) => !path.startsWith(STUDIO)).map(([, css]) => css), ...Object.values(code)].join("\n");
  const known = new Set(elsewhere.match(/(?<=["'`\s.])studio-[\w-]+/g));
  const own = styles.filter(([path]) => path.startsWith(STUDIO)).flatMap(([, css]) => selectors(css))
    .map((selector) => ({ selector: selector.trim(), names: (selector.match(/\.studio-[\w-]+/g) ?? []).map((name) => name.slice(1)) }))
    .filter(({ names }) => names.length > 0);
  expect(own.length).toBeGreaterThan(200);
  expect(own.filter(({ names }) => names.every((name) => known.has(name))).map(({ selector }) => selector)).toEqual([]);
});
