/// <reference types="node" />
// @vitest-environment node
import { expect, it } from "vitest";
import { sourceStyles } from "@/brand/lib/source-styles";

const STUDIO = "/src/features/studio/";
const code = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/features/studio/**"], { query: "?raw", import: "default", eager: true });

it("shares no class name with the rest of the app, so the editor looks the same after a visit to the studio", () => {
  const styles = Object.entries(sourceStyles());
  const own = new Set(styles.filter(([path]) => path.startsWith(STUDIO)).flatMap(([, css]) => css.match(/\.studio-[\w-]+/g) ?? []).map((name) => name.slice(1)));
  const elsewhere = [...styles.filter(([path]) => !path.startsWith(STUDIO)).map(([, css]) => css), ...Object.values(code)].join("\n");
  const known = new Set(elsewhere.match(/(?<=["'`\s.])studio-[\w-]+/g));
  expect(own.size).toBeGreaterThan(100);
  expect([...own].filter((name) => known.has(name))).toEqual([]);
});
